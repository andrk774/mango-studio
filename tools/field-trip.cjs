"use strict";
// Offline reader of the Travel lesson plan. The supplied plan never controls
// filenames, scripts or hardware. Calculations use the same models as Studio.
const {model} = require("../studio/electronics.js");
const {readFileSync}=require("node:fs");
const examples=new Map([
  ["led",[5,2,10,0.05]],["start",[50,1000,0,400,1,5,300]],["rc",[1000,1,5,1]]
]);
function open(plan){
  if(plan.schema!=="studio-trip-1"||!Array.isArray(plan.lessons)||!plan.lessons.length||plan.lessons.length>500)throw Error("Нужна программа Mango Travel");
  return plan.lessons.map(({model:key,stop,minutes,mode})=>{
    if(!examples.has(key)||!["practice","simulation","demo"].includes(mode)||!Number.isSafeInteger(minutes)||minutes<=0||!/^[a-zA-Z0-9_-]{1,24}$/.test(stop))throw Error("Некорректная остановка");
    const args=examples.get(key);
    return {stop,minutes,mode,key,args,result:model(key,args).text};
  })
}
if(require.main===module)console.log(JSON.stringify(open(JSON.parse(readFileSync(process.argv[2],"utf8"))),null,2));
module.exports={open};
