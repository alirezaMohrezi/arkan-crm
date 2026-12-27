import assert from "node:assert/strict";
import { amount, summary } from "../src/app/admin/crm/exports/model.ts";
assert.equal(amount("۱۲٫۳۵"),12.35);
assert.equal(amount("٠.٠٠١",true),0.001);
for (const v of ["", "-1","12.345","2e5"]) assert.ok(Number.isNaN(amount(v)));
const base = {stage:"confirmed",currency:"USD",total:0.3,paid:0.1,follow_up:"2026-01-01"};
const result = summary([base,{...base,stage:"lost"},{...base,stage:"quote"},
  {...base,stage:"delivered",currency:"EUR",total:10,follow_up:"2026-01-02"}],"2026-01-02");
assert.equal(result.overdue,2);
assert.deepEqual([...result.balances],[["USD",20],["EUR",990]]);
console.log("Export checks passed");
