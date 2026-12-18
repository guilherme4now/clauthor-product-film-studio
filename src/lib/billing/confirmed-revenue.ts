export type ConfirmedPayment = { provider:string; externalId:string; status:string; providerConfirmed?:boolean; paidAt?:string; amountBrl:number; totalPaidBrl?:number };
export function confirmedRevenueByMonth(rows:readonly ConfirmedPayment[], now=new Date()) {
  const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'});
  const key=(d:Date)=>{ const parts=formatter.formatToParts(d);return parts.find(p=>p.type==='year')!.value+'-'+parts.find(p=>p.type==='month')!.value; };
  const current=key(now);
  const months=Array.from({length:6},(_,i)=>{const d=new Date(current+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()-5+i);return {month:key(d),received:0,transactions:0};});
  const seen=new Set<string>();let excluded=0;
  for(const row of rows){
    const id=row.provider+':'+row.externalId;if(seen.has(id))continue;seen.add(id);
    if(row.status!=='approved')continue;
    const paidAt=Date.parse(row.paidAt??'');
    const amount=row.amountBrl;
    if(!row.providerConfirmed||!Number.isFinite(paidAt)||paidAt>now.getTime()||!Number.isFinite(amount)||amount<=0){excluded++;continue;}
    const month=months.find(m=>m.month===key(new Date(paidAt)));
    if(month){month.received+=Math.round(amount*100);month.transactions++;}
  }
  return {months:months.map(m=>({...m,received:m.received/100})),excluded};
}
