import {scenario} from './policies.js';
import {campResult} from './benchmarks.js';
for(const policy of ['center','active','human','tactical'])for(let seed=1;seed<=5;seed++)console.log(JSON.stringify(scenario({seed,policy,maxTime:650})));
console.log(JSON.stringify({parkAfterThird:scenario({seed:1,maxTime:600,afterThirdIdle:true})}));
for(const weapon of [1,2,3])console.log(JSON.stringify({maxedCenterCamp:campResult({wave:7,weapon})}));
