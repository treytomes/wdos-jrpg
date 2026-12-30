// Optional focused probes. The normal gameplay suite still runs test-errand.mjs.
import {scenario} from '../test-v5.mjs';
const cases = ['reset','allocation','attachment','cancel','release','text'];
const selected = process.env.ROWAN_CASE;
if (selected && !cases.includes(selected)) throw Error('Unknown ROWAN_CASE');
for (const name of selected ? [selected] : cases) await scenario('rowan-'+name);
