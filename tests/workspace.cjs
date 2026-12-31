const fs = require("node:fs");
const assert = require("node:assert/strict");
const Engineering=require("../studio/engineering");
const Graph=require("../flow/graph");
const source=fs.readFileSync(__dirname+"/../studio/workbench.js","utf8");
const fn=source.slice(source.indexOf("function workspaceCircuit("));
const exportCopy=require("node:vm").runInNewContext(fn+"\nworkspaceCircuit",{Graph,Engineering});
for(const board of Object.keys(Graph.boards)){
  const p=Graph.make(board);
  p.broker="private-connection";
  p.notes="private-notes";
  p.nodes[0].label="private-person";
  const r=exportCopy(p);
  assert.equal(r.nodes.length,3);
  for (const v of Object.values(r.vectors)) {
    assert.equal(v.expected[3].length,24);
    assert.deepEqual(v.expected[3],Engineering.simulate(p,v.csv).samples.map(x=>x.values[3]));
  }
  assert.equal(r.revision,Graph.programId(p));
  assert.equal(r.board,board);
  assert(!JSON.stringify(r).includes("private-"));
  assert(Object.keys(r.lines).length);
  if(process.argv[2]==="json"&&board==="dev")console.log(JSON.stringify(r));
}
