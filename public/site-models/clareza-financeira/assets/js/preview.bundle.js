/* Original Clauthor HTML5 preview, local interaction only. */
(() => {
 const {onReady,initBase}=globalThis.ClauthorSitePreview;
 onReady(()=>{
   initBase();
   const goal=document.getElementById('goal'),current=document.getElementById('current'),months=document.getElementById('months'),output=document.getElementById('monthly');
   function calculate(){
     const g=goal.valueAsNumber,c=current.valueAsNumber,m=months.valueAsNumber;
     if(!Number.isFinite(g)||!Number.isFinite(c)||!Number.isFinite(m)||g<0||c<0||m<1||m>600||!Number.isInteger(m)||g>100000000||c>100000000){output.textContent='Confira os valores';return;}
     output.textContent=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Math.max(0,g-c)/m);
   }
   [goal,current,months].forEach(input=>input.addEventListener('input',calculate));calculate();

 });
})();
