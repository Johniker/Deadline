import {scenario} from './policies.js';
for(const policy of ['center','active','human'])for(let seed=1;seed<=5;seed++)console.log(JSON.stringify(scenario({seed,policy,maxTime:420})));
console.log(JSON.stringify({parkAfterThird:scenario({seed:1,maxTime:600,afterThirdIdle:true})}));
