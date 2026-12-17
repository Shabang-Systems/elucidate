import 'mathjax-full/js/input/tex/physics/PhysicsConfiguration.js';
import {mathjax} from 'mathjax-full/js/mathjax.js';
import {TeX} from 'mathjax-full/js/input/tex.js';
import {SVG} from 'mathjax-full/js/output/svg.js';
import {liteAdaptor} from 'mathjax-full/js/adaptors/liteAdaptor.js';
import {RegisterHTMLHandler} from 'mathjax-full/js/handlers/html.js';
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js';
import 'mathjax-full/js/input/tex/color/ColorConfiguration.js';
import 'mathjax-full/js/input/tex/newcommand/NewcommandConfiguration.js';
const adaptor=liteAdaptor();
RegisterHTMLHandler(adaptor);
export function typeset(source){
 const input = new TeX({packages:['base','ams','physics','color','newcommand'],maxMacros:1000,maxBuffer:8192,formatError:(_,error)=>{throw error;}});
 const doc=mathjax.document('',{InputJax:input,OutputJax:new SVG({fontCache:'none'})});
 return adaptor.outerHTML(doc.convert(source,{display:true}));
}
