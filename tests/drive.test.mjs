import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function sandbox() {
    const context = vm.createContext({
        console, crypto, URL, URLSearchParams, AbortSignal, Uint8Array, TextEncoder, File, Blob,
        location: { origin: 'http://localhost:5000' }, setTimeout: () => {},
        EJS_emulator: { displayMessage() {} }
    });
    context.window = context;
    for (const file of ['drive.js', 'saves.js']) {
        const code = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
        vm.runInContext(code.replace('__FREE_RETRO_PICKER_KEY__', 'test-key'), context);
    }
    context.google = { accounts: { oauth2: {
        initTokenClient: config => ({ requestAccessToken: () => {
            assert.equal(config.scope, 'https://www.googleapis.com/auth/drive.file');
            config.callback({ access_token: 'mock', expires_in: 3600 });
        }}),
        hasGrantedAllScopes: () => true, revoke() {}
    }}};
    return context;
}

const rom = new File(['fixture'], 'test.nes');
const json = value => Response.json(value);
test('Drive file round trip, folder reuse and separation by contents and system', async () => {
    const c = sandbox();
    const objects = [];
    let upload;
    c.fetch = async (path, options) => {
        const url = new URL(path);
        assert.equal(url.hostname, 'www.googleapis.com');
        assert.equal(options.headers.Authorization, 'Bearer mock');
        if (url.searchParams.has('q')) {
            const key = url.searchParams.get('q').match(/value='([^']+)'/)[1];
            return json({ files: objects.filter(o => o.appProperties.freeRetroV1 === key).reverse() });
        }
        if (options.method === 'POST') {
            const meta = JSON.parse(options.body);
            if (url.searchParams.get('uploadType') === 'resumable') {
                assert.deepEqual(meta.parents, ['folder']);
                upload = meta;
                return new Response('', { headers: {Location: 'https://www.googleapis.com/upload/session'} });
            }
            assert.equal(meta.name, 'Free Retro');
            objects.push({ ...meta, id: 'folder' });
            return json({ id: 'folder' });
        }
        if (options.method === 'PUT') {
            const id = String(objects.length);
            objects.push({ ...upload, id, bytes: options.body, size: String(options.body.length) });
            return json({ id });
        }
        assert.equal(url.searchParams.get('alt'), 'media');
        return new Response(objects[url.pathname.split('/').pop()].bytes);
    };
    const drive = c.freeRetroDrive;
    await drive.connect();
    const game = await drive.forGame(rom, 'nes');
    assert.equal(await game.load('state'), null);
    await game.save('state', 'one.state', Uint8Array.of(1));
    await game.save('srm', 'one.srm', Uint8Array.of(2));
    await game.save('state', 'two.state', Uint8Array.of(3));
    assert.equal(objects.length, 4);
    const renamed = await drive.forGame(new File([rom], 'other.nes'), 'nes');
    assert.deepEqual(await renamed.load('state'), Uint8Array.of(3));
    assert.deepEqual(await renamed.load('srm'), Uint8Array.of(2));
    assert.equal(await (await drive.forGame(rom, 'gb')).load('state'), null);
    assert.equal(await (await drive.forGame(new File(['other'], rom.name), 'nes')).load('state'), null);
    drive.disconnect();
    await assert.rejects(game.load('state'), /만료/);
});

test('failed download is not treated as an empty library, 401 invalidates token', async () => {
    const c = sandbox(), d = c.freeRetroDrive;
    await d.connect();
    const game = await d.forGame(rom, 'nes');
    c.fetch = async () => json({ files: [{id:'1', size:20}] });
    await assert.rejects(game.load('state'), /다운로드/);
    c.fetch = async () => new Response(null, {status:403});
    await assert.rejects(game.load('state'), /403/);
    c.fetch = async () => new Response(null, {status:401});
    await assert.rejects(game.load('state'), /만료/);
    c.fetch = async () => assert.fail('no request after 401');
    await assert.rejects(game.load('state'), /만료/);
});

test('denied permission and popup cancellation', async () => {
    const c = sandbox(), oauth = c.google.accounts.oauth2;
    oauth.hasGrantedAllScopes = () => false;
    await assert.rejects(c.freeRetroDrive.connect(), /권한/);
    oauth.initTokenClient = config => ({requestAccessToken: () => config.error_callback()});
    await assert.rejects(c.freeRetroDrive.connect(), /로그인/);
});

test('Picker cancel and selected ROM use only the selected media URL', async () => {
    const c = sandbox(), d = c.freeRetroDrive;
    await d.connect();
    c.gapi = {load: (_, opts) => opts.callback()};
    let result = {action:'cancel'};
    c.google.picker = {
        Action:{PICKED:'picked', CANCEL:'cancel'}, ViewId:{DOCS:'docs'},
        DocsView: class { setIncludeFolders(){return this} setSelectFolderEnabled(){return this} },
        PickerBuilder: class {
            addView(){return this} setOAuthToken(){return this} setDeveloperKey(){return this}
            setAppId(){return this} setOrigin(){return this} setTitle(){return this}
            setCallback(cb){this.cb=cb;return this} build(){return this} setVisible(){this.cb(result)}
        }
    };
    assert.equal(await d.pick(['.nes']), null);
    result = {action:'picked',docs:[{id:'only',name:'my.NES'}]};
    c.fetch = async (path, options) => {
        assert.match(path, /files\/only\?alt=media/);
        assert.equal(options.method, undefined);
        return new Response(rom);
    };
    assert.equal(await (await d.pick(['.nes'])).text(), 'fixture');
    await assert.rejects(d.pick(['.gb']), /형식/);
});

function emulator(c, options) {
    const gm = {
        functions:{saveSaveFiles(){}}, getState:()=>Uint8Array.of(7), supportsStates:()=>true,
        getSaveFile:()=>Uint8Array.of(9)
    };
    c.installSaves(gm, {name:'test', timestamp:()=> 'now', overlay:{style:{}}, ...options});
    return gm;
}

test('ESC waits for F1 and its own state/SRM, ignores overlapping exits', async () => {
    const c = sandbox(), calls = [];
    let release;
    const wait = new Promise(resolve => {release=resolve});
    c.location.reload = () => calls.push('exit');
    const gm = emulator(c, {drive:{async save(kind, name, data) {
        calls.push(kind + data[0]);
        await wait;
    }}});
    gm.screenshotAndSave();
    const exit = gm.escapeAndSave();
    gm.escapeAndSave();
    await Promise.resolve();
    assert.deepEqual(calls, ['state7']);
    release();
    await exit;
    assert.deepEqual(calls, ['state7','state7','srm9','exit']);
});

test('upload error produces a local backup and a warning', async () => {
    const c = sandbox(), calls = [];
    c.document = {body:{appendChild(){}},createElement:()=>({remove(){}, click(){calls.push(this.download)}})};
    c.alert = text => calls.push(text);
    const gm = emulator(c, {drive:{save:async()=>{throw Error('offline')}}});
    await gm.screenshotAndSave();
    assert.equal(calls[0], 'test-now.state');
    assert.match(calls[1], /offline/);
});

test('Dropbox still receives latest and timestamped state on F1', async () => {
    const c = sandbox(), calls = [];
    const gm = emulator(c, {dropbox:{filesUpload:async ({path})=>calls.push(path)}});
    await gm.screenshotAndSave();
    assert.deepEqual(calls, ['/test.state','/test-now.state']);
});
