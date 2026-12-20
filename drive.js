// Only the public Web client ID belongs in source. Pages supplies the restricted Picker browser key.
(() => {
    const clientId = '894562967687-09m2bhvkior7ih6p8a2lu4em63r9it95.apps.googleusercontent.com';
    const pickerKey = '__FREE_RETRO_PICKER_KEY__';
    const scope = 'https://www.googleapis.com/auth/drive.file';
    const files = 'https://www.googleapis.com/drive/v3/files';
    const expired = 'Google 연결이 만료됐습니다. 다시 연결하세요.';
    let token = '', expires = 0;

    function connect() {
        return new Promise((resolve, reject) => {
            const oauth = window.google?.accounts?.oauth2;
            if (!oauth) throw new Error('Google 로그인 모듈을 불러오지 못했습니다. 네트워크와 차단 설정을 확인하세요.');
            oauth.initTokenClient({
                client_id: clientId, scope, include_granted_scopes: false,
                callback(response) {
                    if (!response.access_token || !oauth.hasGrantedAllScopes(response, scope)) {
                        reject(new Error('Drive 파일 권한이 필요합니다. 연결을 다시 시도하세요.'));
                        return;
                    }
                    token = response.access_token;
                    expires = Date.now() + Number(response.expires_in) * 1000;
                    resolve();
                },
                error_callback: () => reject(new Error('Google 로그인 창이 닫혔거나 차단됐습니다.'))
            }).requestAccessToken();
        });
    }

    function disconnect() {
        const old = token;
        token = '';
        expires = 0;
        if (old) window.google?.accounts?.oauth2?.revoke(old, () => {});
    }

    async function request(url, options = {}, format = 'json') {
        if (!token || Date.now() >= expires) throw new Error(expired);
        const response = await fetch(url, {
            ...options, headers: { ...options.headers, Authorization: 'Bearer ' + token },
            signal: AbortSignal.timeout(120000)
        });
        if (response.status === 401) {
            token = '';
            throw new Error(expired);
        }
        if (!response.ok) throw new Error('Google Drive 요청 실패 (' + response.status + ')');
        return format === 'response' ? response : response[format]();
    }

    // The query contains only app constants and a locally generated hex fingerprint.
    async function latest(key) {
        const query = new URLSearchParams({
            q: "trashed = false and appProperties has { key='freeRetroV1' and value='" + key + "' }",
            spaces: 'drive', orderBy: 'createdTime desc', pageSize: '10',
            fields: 'nextPageToken,incompleteSearch,files(id,name,size)'
        });
        do {
            const page = await request(files + '?' + query);
            if (page.incompleteSearch) throw new Error('Drive 검색이 완료되지 않았습니다. 다시 시도하세요.');
            if (page.files.length) return page.files[0];
            if (!page.nextPageToken) return null;
            query.set('pageToken', page.nextPageToken);
        } while (true);
    }

    async function folder() {
        const existing = await latest('folder');
        if (existing) return existing.id;
        const created = await request(files, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'Free Retro', mimeType: 'application/vnd.google-apps.folder',
                                   appProperties: { freeRetroV1: 'folder' } })
        });
        return created.id;
    }

    async function fingerprint(file, core) {
        // Hash large disc images in bounded chunks, so the whole ROM never has to fit in JS memory.
        const parts = [core];
        const chunk = 8 * 1024 * 1024;
        const hash = async bytes => {
            const digest = await crypto.subtle.digest('SHA-256', bytes);
            return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
        };
        for (let offset = 0; offset < file.size; offset += chunk)
            parts.push(await hash(await file.slice(offset, offset + chunk).arrayBuffer()));
        return hash(new TextEncoder().encode(parts.join(':')));
    }

    async function forGame(file, core) {
        const key = await fingerprint(file, core);
        let parent;
        return {
            async load(kind) {
                const item = await latest(key + '.' + kind);
                if (!item) return null;
                if (!(item.size > 0 && item.size <= 128 * 1024 * 1024)) throw new Error('세이브 크기를 확인하세요.');
                const data = await request(files + '/' + encodeURIComponent(item.id) + '?alt=media', {}, 'arrayBuffer');
                if (data.byteLength !== Number(item.size)) throw new Error('세이브 다운로드가 완료되지 않았습니다.');
                return new Uint8Array(data);
            },
            async save(kind, name, data) {
                // Keep independent snapshots. An older session must never overwrite another device's save.
                if (!data.byteLength || data.byteLength > 128 * 1024 * 1024) throw new Error('세이브 크기를 확인하세요.');
                parent ??= await folder();
                const init = await request('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-Upload-Content-Type': 'application/octet-stream',
                               'X-Upload-Content-Length': String(data.byteLength) },
                    body: JSON.stringify({ name, parents: [parent], appProperties: { freeRetroV1: key + '.' + kind } })
                }, 'response');
                const location = init.headers.get('Location');
                if (!location || new URL(location).origin !== 'https://www.googleapis.com')
                    throw new Error('Drive 업로드 주소를 확인할 수 없습니다.');
                const result = await request(location, {
                    method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: data
                });
                if (!result.id) throw new Error('업로드 완료를 확인할 수 없습니다.');
            }
        };
    }

    async function pick(accept) {
        if (pickerKey.startsWith('__')) throw new Error('Drive 롬 선택은 배포된 Free Retro에서 사용할 수 있습니다.');
        if (!window.gapi) throw new Error('Google Picker를 불러오지 못했습니다.');
        if (!token || Date.now() >= expires) throw new Error(expired);
        await new Promise((resolve, reject) => {
            const fail = () => reject(new Error('Google Picker 연결에 실패했습니다.'));
            gapi.load('picker', { callback: resolve, onerror: fail, timeout: 15000, ontimeout: fail });
        });
        const p = google.picker;
        const file = await new Promise((resolve, reject) => {
            const view = new p.DocsView(p.ViewId.DOCS).setIncludeFolders(true).setSelectFolderEnabled(false);
            new p.PickerBuilder().addView(view).setOAuthToken(token).setDeveloperKey(pickerKey)
                .setAppId(clientId.split('-')[0]).setOrigin(location.origin).setTitle('Free Retro · 롬 선택')
                .setCallback(data => {
                    if (data.action === p.Action.PICKED) resolve(data.docs[0]);
                    if (data.action === p.Action.CANCEL) resolve(null);
                    if (data.action === 'error') reject(new Error('Drive 파일 선택 실패'));
                }).build().setVisible(true);
        });
        if (!file) return null;
        if (!accept.includes('.' + file.name.split('.').pop().toLowerCase())) throw new Error('지원하지 않는 롬 형식입니다.');
        const blob = await request(files + '/' + encodeURIComponent(file.id) + '?alt=media&supportsAllDrives=true', {}, 'blob');
        return new File([blob], file.name);
    }

    window.freeRetroDrive = { connect, disconnect, forGame, pick };
})();
