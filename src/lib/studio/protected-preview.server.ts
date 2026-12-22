import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';
import { Buffer } from 'node:buffer';
import { renderProtectedPreview,validateRasterSize } from './preview-raster';

const MAX_BYTES=12*1024*1024;
/** Reject unsupported outputs instead of returning the unprotected original. */
export function protectStudioPreview(imageDataUrl:string):string {
 const match=/^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/.exec(imageDataUrl);
 if(!match||match[2].length>MAX_BYTES*4/3+8)throw Error('unsupported_preview_encoding');
 const bytes=Buffer.from(match[2],'base64');
 if(!bytes.length||bytes.length>MAX_BYTES)throw Error('invalid_preview_size');
 let decoded:{width:number;height:number;data:Uint8Array};
 if(match[1]==='png'){
  if(bytes.length<24||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||bytes.toString('ascii',12,16)!=='IHDR')throw Error('invalid_png');
  validateRasterSize(bytes.readUInt32BE(16),bytes.readUInt32BE(20));
  decoded=PNG.sync.read(bytes);
 }else{
  decoded=jpeg.decode(bytes,{useTArray:true,maxResolutionInMP:12,maxMemoryUsageInMB:128});
 }
 const raster=renderProtectedPreview(decoded);
 const output=jpeg.encode({width:raster.width,height:raster.height,data:Buffer.from(raster.data)},80);
 return `data:image/jpeg;base64,${Buffer.from(output.data).toString('base64')}`;
}
