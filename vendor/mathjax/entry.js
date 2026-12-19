import 'mathjax-full/js/input/tex/cancel/CancelConfiguration.js';
import 'mathjax-full/js/input/tex/physics/PhysicsConfiguration.js';
import {mathjax} from 'mathjax-full/js/mathjax.js';
import {SerializedMmlVisitor} from 'mathjax-full/js/core/MmlTree/SerializedMmlVisitor.js';
import {STATE} from 'mathjax-full/js/core/MathItem.js';
import {TeX} from 'mathjax-full/js/input/tex.js';
import {SVG} from 'mathjax-full/js/output/svg.js';
import {liteAdaptor} from 'mathjax-full/js/adaptors/liteAdaptor.js';
import {RegisterHTMLHandler} from 'mathjax-full/js/handlers/html.js';
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js';
import 'mathjax-full/js/input/tex/color/ColorConfiguration.js';
import 'mathjax-full/js/input/tex/newcommand/NewcommandConfiguration.js';
const adaptor=liteAdaptor();
RegisterHTMLHandler(adaptor);
function equation(source){
 const input = new TeX({packages:['base','ams','physics','color','newcommand','enclose','cancel'],maxMacros:1000,maxBuffer:8192,formatError:(_,error)=>{throw error;}});
 return mathjax.document('',{InputJax:input,OutputJax:new SVG({fontCache:'none'})});
}
export function typeset(source){
 return adaptor.outerHTML(equation(source).convert(source,{display:true}));
}
export function mathML(source){
 const tree=equation(source).convert(source,{display:true,end:STATE.COMPILED});
 return new SerializedMmlVisitor().visitTree(tree);
}
