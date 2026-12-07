import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('formats landlines and mobile numbers without changing their digits', () => {
    const source = fs.readFileSync(new URL('../../resources/js/app.js', import.meta.url), 'utf8');
    const context = vm.createContext({});
    vm.runInContext(source.slice(source.indexOf('const digitsOnly'), source.indexOf('const maskFormatters')) + '; globalThis.phone = formatPhone;', context);
    assert.equal(context.phone('4733334444'), '(47) 3333-4444');
    assert.equal(context.phone('47999991111'), '(47) 99999-1111');
    assert.equal(context.phone('(47) 3333-4444'), '(47) 3333-4444');
    assert.equal(context.phone(''), '');
});
