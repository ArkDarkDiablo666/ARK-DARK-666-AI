// Promptfoo deterministic fixture: real ARK routing/policy, no LLM or network.
import {teamLevels97} from '../lib/agent-profile-v91.js';
import {selectSkillCandidates} from '../lib/gen/skill-routing-v93.js';
export default class ArkEvaluation97 {
 id(){return 'ark-v97-local-contracts'}
 async callApi(prompt){
  try{
   const x=JSON.parse(prompt);
   if(x.kind==='graph'){try{return {output:JSON.stringify(teamLevels97(x.members,x.dependencies))}}catch{return {output:'INVALID_GRAPH'}}}
   if(x.kind==='skills')return {output:JSON.stringify(selectSkillCandidates(x.input).ids)};
   return {error:'Unknown local fixture'};
  }catch{return {error:'Invalid local fixture'}}
 }
}
