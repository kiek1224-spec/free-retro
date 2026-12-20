// The embedded GameManager also flushes SRAM on unload. Upload only explicit
// saves and ESC, so an unload cannot create a second, reset copy of the save.
window.installSaves = function (gm, { name, drive, dropbox, overlay, timestamp, restoredSrm }) {
    let pending = Promise.resolve(), exiting = false, busy = false;
    const message = text => window.EJS_emulator.displayMessage(text, 4000);

    function download(data, filename) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }));
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    }

    function capture(kind, data) {
        if (!data?.byteLength) return null;
        return { kind, bytes: new Uint8Array(data).slice(), filename: name + '-' + timestamp() + '.' + kind };
    }

    async function saveOne({ kind, bytes, filename }, exit) {
        const current = name + '.' + kind;
        if (drive) return drive.save(kind, filename, bytes);
        if (dropbox) {
            const upload = path => dropbox.filesUpload({ path: '/' + path, contents: bytes, mode: 'overwrite' });
            await upload(current);
            if (!exit && kind === 'state') await upload(filename);
            return;
        }
        download(bytes, kind === 'srm' ? current : filename);
    }

    async function save(items, exit, captureError) {
        let error = captureError;
        for (const item of items.filter(Boolean)) {
            try {
                await saveOne(item, exit);
            } catch (err) {
                error = err.message || '업로드 실패';
                download(item.bytes, item.filename);
            }
        }
        if (error) {
            overlay.style.display = 'none';
            const warning = error + '\n저장을 완료하지 못했습니다. 다운로드한 백업을 확인하세요.';
            if (exit) return confirm(warning + '\n게임을 종료할까요? 취소하면 게임으로 돌아갑니다.');
            alert(warning);
        } else if (!exit) {
            message((drive ? 'Google Drive' : dropbox ? 'Dropbox' : '로컬') + ' 저장 완료');
        }
        return true;
    }

    // Copy WASM buffers before waiting. Queue ESC behind an in-flight F1.
    function enqueue(items, exit = false, error = '') {
        if (exiting) return;
        if (busy && !exit) return message('저장 중입니다. 잠시 후 다시 시도하세요.');
        if (!items.some(Boolean) && !exit) return message('저장할 데이터가 없습니다.');
        busy = true;
        exiting = exit;
        if (!exit && (drive || dropbox)) message('세이브 업로드 중…');
        pending = pending.then(() => save(items, exit, error)).then(done => {
            if (exit && done) location.reload();
        }).catch(err => {
            overlay.style.display = 'none';
            alert('저장 오류 · ' + err.message);
        }).finally(() => {
            if (exit) exiting = false;
            if (!exiting) busy = false;
        });
        return pending;
    }

    gm.screenshotAndSave = () => {
        if (busy) return;
        try { return enqueue([capture('state', gm.getState())]); }
        catch { message('이 게임의 상태를 저장할 수 없습니다.'); }
    };
    gm.escapeAndSave = () => {
        if (exiting) return;
        const items = [];
        let error = '';
        try {
            if (gm.supportsStates()) items.push(capture('state', gm.getState()));
        } catch { error = '상태 저장 실패'; }
        try {
            gm.functions.saveSaveFiles();
            items.push(capture('srm', gm.getSaveFile(false)));
        } catch { error = '게임 내 저장 추출 실패'; }
        if (!items.some(Boolean)) error = '저장할 데이터가 없습니다.';
        return enqueue(items, true, error);
    };
    window.EJS_gameManagerInstance = gm;
    gm.freeRetroSave = (kind, bytes) => enqueue([capture(kind, bytes)]);

    if (restoredSrm) {
        const path = gm.getSaveFilePath();
        if (!path) throw new Error('이 코어의 SRM 경로를 찾을 수 없습니다.');
        const dir = path.slice(0, path.lastIndexOf('/'));
        if (dir && !gm.FS.analyzePath(dir).exists) gm.FS.mkdirTree(dir);
        gm.FS.writeFile(path, restoredSrm);
        gm.loadSaveFiles();
    }
};
