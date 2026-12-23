export type RgbaRaster = {width:number;height:number;data:Uint8Array};
const FONT:Record<string,string[]>={
 C:['01110','10001','10000','10000','10000','10001','01110'],
 L:['10000','10000','10000','10000','10000','10000','11111'],
 A:['01110','10001','10001','11111','10001','10001','10001'],
 U:['10001','10001','10001','10001','10001','10001','01110'],
 T:['11111','00100','00100','00100','00100','00100','00100'],
 H:['10001','10001','10001','11111','10001','10001','10001'],
 O:['01110','10001','10001','10001','10001','10001','01110'],
 R:['11110','10001','10001','11110','10100','10010','10001'],
 P:['11110','10001','10001','11110','10000','10000','10000'],
 E:['11111','10000','10000','11110','10000','10000','11111'],
 V:['10001','10001','10001','10001','10001','01010','00100'],
 I:['11111','00100','00100','00100','00100','00100','11111'],
 ' ':['00000','00000','00000','00000','00000','00000','00000'],
};
export const MAX_PREVIEW_EDGE=768;
export function validateRasterSize(width:number,height:number){
 if (!Number.isInteger(width)||!Number.isInteger(height)||width<32||height<32||width>4096||height>4096||width*height>12_000_000) throw Error('unsupported_preview_dimensions');
}
/** Render pixels on the server; the original is never sent to an unpaid user. */
export function renderProtectedPreview(input:RgbaRaster):RgbaRaster {
 validateRasterSize(input.width,input.height);
 if(input.data.length!==input.width*input.height*4)throw Error('bad_raster');
 const scale=Math.min(1,MAX_PREVIEW_EDGE/Math.max(input.width,input.height));
 const width=Math.max(1,Math.round(input.width*scale)),height=Math.max(1,Math.round(input.height*scale));
 const data=new Uint8Array(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const si=(Math.min(input.height-1,Math.floor(y/scale))*input.width+Math.min(input.width-1,Math.floor(x/scale)))*4;
   const di=(y*width+x)*4;const alpha=input.data[si+3]/255;
   for(let ch=0;ch<3;ch++)data[di+ch]=Math.round(input.data[si+ch]*alpha+255*(1-alpha));
   data[di+3]=255;
 }
 const label='CLAUTHOR PREVIA', unit=Math.max(1,Math.floor(Math.min(width,height)/160)), textW=label.length*6*unit;
 const blend=(x:number,y:number,white:boolean)=>{if(x<0||y<0||x>=width||y>=height)return;const i=(y*width+x)*4;for(let k=0;k<3;k++)data[i+k]=Math.round(data[i+k]*0.43+(white?255:0)*0.57);};
 for(const yf of [0.25,0.5,0.75]){
  const startX=Math.max(0,Math.floor((width-textW)/2)),startY=Math.max(0,Math.floor(height*yf-3*unit));
  for(let index=0;index<label.length;index++){const glyph=FONT[label[index]];for(let row=0;row<7;row++)for(let col=0;col<5;col++)if(glyph[row][col]==='1')for(let dy=0;dy<unit;dy++)for(let dx=0;dx<unit;dx++){const x=startX+(index*6+col)*unit+dx,y=startY+row*unit+dy;blend(x+1,y+1,false);blend(x,y,true);}}
 }
 return {width,height,data};
}
