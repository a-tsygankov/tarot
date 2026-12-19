import { describe, it, expect, vi } from 'vitest';
import { checkUiRelease } from './ui-update.js';
const current = {ui:'2.4.12',build:'abc'};
const check = (release: unknown) => checkUiRelease(current, '/tarot/version.json', vi.fn(async (url, options) => {
    expect(String(url)).toContain('_version_check=');
    expect(options?.cache).toBe('no-store');
    return {ok:true,json:async()=>release} as Response;
}));
describe('UI release check', () => {
    it('recognizes current build', async()=>expect((await check(current)).status).toBe('current'));
    it('recognizes update, rollback and changed build', async()=>{
        for(const release of [{ui:'2.4.13'},{ui:'2.4.11'},{ui:current.ui,build:'def'}]) expect((await check(release)).status).toBe('update');
    });
    it('tolerates offline or invalid manifest', async()=>{
        expect((await check({})).status).toBe('unavailable');
        expect((await checkUiRelease(current,'/version.json',vi.fn(async()=>{throw Error('offline')}))).status).toBe('unavailable');
    });
});
