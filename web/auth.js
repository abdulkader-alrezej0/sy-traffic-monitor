//  Abdulkader Alrezej
(function(root){
'use strict';
const MASK=(1n<<64n)-1n;
const IV=['6a09e667f3bcc908','bb67ae8584caa73b','3c6ef372fe94f82b','a54ff53a5f1d36f1','510e527fade682d1','9b05688c2b3e6c1f','1f83d9abfb41bd6b','5be0cd19137e2179'].map(x=>BigInt('0x'+x));
const K=(
'428a2f98d728ae22 7137449123ef65cd b5c0fbcfec4d3b2f e9b5dba58189dbbc 3956c25bf348b538 59f111f1b605d019 923f82a4af194f9b ab1c5ed5da6d8118 '+
'd807aa98a3030242 12835b0145706fbe 243185be4ee4b28c 550c7dc3d5ffb4e2 72be5d74f27b896f 80deb1fe3b1696b1 9bdc06a725c71235 c19bf174cf692694 '+
'e49b69c19ef14ad2 efbe4786384f25e3 0fc19dc68b8cd5b5 240ca1cc77ac9c65 2de92c6f592b0275 4a7484aa6ea6e483 5cb0a9dcbd41fbd4 76f988da831153b5 '+
'983e5152ee66dfab a831c66d2db43210 b00327c898fb213f bf597fc7beef0ee4 c6e00bf33da88fc2 d5a79147930aa725 06ca6351e003826f 142929670a0e6e70 '+
'27b70a8546d22ffc 2e1b21385c26c926 4d2c6dfc5ac42aed 53380d139d95b3df 650a73548baf63de 766a0abb3c77b2a8 81c2c92e47edaee6 92722c851482353b '+
'a2bfe8a14cf10364 a81a664bbc423001 c24b8b70d0f89791 c76c51a30654be30 d192e819d6ef5218 d69906245565a910 f40e35855771202a 106aa07032bbd1b8 '+
'19a4c116b8d2d0c8 1e376c085141ab53 2748774cdf8eeb99 34b0bcb5e19b48a8 391c0cb3c5c95a63 4ed8aa4ae3418acb 5b9cca4f7763e373 682e6ff3d6b2b8a3 '+
'748f82ee5defb2fc 78a5636f43172f60 84c87814a1f0ab72 8cc702081a6439ec 90befffa23631e28 a4506cebde82bde9 bef9a3f7b2c67915 c67178f2e372532b '+
'ca273eceea26619c d186b8c721c0c207 eada7dd6cde0eb1e f57d4f7fee6ed178 06f067aa72176fba 0a637dc5a2c898a6 113f9804bef90dae 1b710b35131c471b '+
'28db77f523047d84 32caab7b40c72493 3c9ebe0a15c9bebc 431d67c49c100d4c 4cc5d4becb3e42b6 597f299cfc657e2a 5fcb6fab3ad6faec 6c44198c4a475817'
).split(' ').map(x=>BigInt('0x'+x));
const bytes=x=>typeof x==='string'?new TextEncoder().encode(x):new Uint8Array(x);
const hex=x=>Array.from(bytes(x),b=>b.toString(16).padStart(2,'0')).join('');
function unhex(x){if(typeof x!=='string'||x.length%2||!/^[a-f0-9]*$/i.test(x))throw Error('Invalid hex');return Uint8Array.from(x.match(/../g)||[],b=>parseInt(b,16));}
function concat(...parts){parts=parts.map(bytes);const a=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let i=0;for(const p of parts){a.set(p,i);i+=p.length;}return a;}
const rotr=(x,n)=>((x>>n)|(x<<(64n-n)))&MASK;
function sha512(value){
 const input=bytes(value),len=Math.ceil((input.length+17)/128)*128;
 const data=new Uint8Array(len);data.set(input);data[input.length]=128;
 let bits=BigInt(input.length)*8n;for(let i=len-1;i>=len-16;i--){data[i]=Number(bits&255n);bits>>=8n;}
 const state=IV.slice(),w=Array(80).fill(0n);
 for(let off=0;off<len;off+=128){
  for(let i=0;i<16;i++){let x=0n;for(let j=0;j<8;j++)x=(x<<8n)|BigInt(data[off+i*8+j]);w[i]=x;}
  for(let i=16;i<80;i++){const a=w[i-15],b=w[i-2];w[i]=(w[i-16]+(rotr(a,1n)^rotr(a,8n)^(a>>7n))+w[i-7]+(rotr(b,19n)^rotr(b,61n)^(b>>6n)))&MASK;}
  let [a,b,c,d,e,f,g,h]=state;
  for(let i=0;i<80;i++){
   const t1=(h+(rotr(e,14n)^rotr(e,18n)^rotr(e,41n))+((e&f)^((~e)&g))+K[i]+w[i])&MASK;
   const t2=((rotr(a,28n)^rotr(a,34n)^rotr(a,39n))+((a&b)^(a&c)^(b&c)))&MASK;
   h=g;g=f;f=e;e=(d+t1)&MASK;d=c;c=b;b=a;a=(t1+t2)&MASK;
  }
  [a,b,c,d,e,f,g,h].forEach((x,i)=>{state[i]=(state[i]+x)&MASK;});
 }
 return unhex(state.map(x=>x.toString(16).padStart(16,'0')).join(''));
}
function hmac(key,value){
 key=bytes(key);if(key.length>128)key=sha512(key);
 const inner=new Uint8Array(128).fill(0x36),outer=new Uint8Array(128).fill(0x5c);
 for(let i=0;i<key.length;i++){inner[i]^=key[i];outer[i]^=key[i];}
 return sha512(concat(outer,sha512(concat(inner,bytes(value)))));
}
function randomHex(n=16){const a=new Uint8Array(n);if(!root.crypto?.getRandomValues)throw Error('Browser random generator unavailable');root.crypto.getRandomValues(a);return hex(a);}
function verifier(password,salt,username='admin'){
 if(!/^[0-9a-f]{32}$/.test(salt)||username!=='admin')throw Error('Invalid login parameters');
 return sha512(concat('SYHM-PASSWORD-v1\0',username,'\0',salt,'\0',password));
}
function context(boot,challenge,sid,client='portal'){
 if(!/^[0-9a-f]{32}$/.test(boot)||!/^[0-9a-f]{32}$/.test(challenge)||!/^[0-9a-f]{32}$/.test(sid)||client!=='portal')throw Error('Invalid authentication context');
 return [boot,challenge,sid,client].join('\n');
}
function login(password,p){
 const key=verifier(password,p.salt),ctx=context(p.boot,p.challenge,p.sid,p.client);
 return {proof:hex(hmac(key,'SYHM-LOGIN-v1\n'+ctx)),key:hmac(key,'SYHM-SESSION-v1\n'+ctx)};
}
function sign(key,p){
 const client=p.client??'portal';
 if(!Number.isSafeInteger(p.seq)||p.seq<1||typeof p.payload!=='string'||p.payload.length>8192||client!=='portal')throw Error('Invalid request');
 if(!/^[0-9a-f]{32}$/.test(p.boot)||!/^[0-9a-f]{32}$/.test(p.sid))throw Error('Invalid session');
 const digest=hex(sha512(p.payload));
 return hex(hmac(key,['SYHM-REQUEST-v1',p.boot,p.sid,client,String(p.seq),digest].join('\n')));
}
function equal(left,right){left=bytes(left);right=bytes(right);if(left.length!==right.length)return false;let d=0;for(let i=0;i<left.length;i++)d|=left[i]^right[i];return d===0;}
function responseKeys(key){return {enc:hmac(key,'SYHM-ENC-KEY-v1'),mac:hmac(key,'SYHM-MAC-KEY-v1')};}
function streamXor(key,value,p){
 const input=bytes(value),out=new Uint8Array(input.length);
 if(!/^[0-9a-f]{32}$/.test(p.boot)||!/^[0-9a-f]{32}$/.test(p.sid)||!/^[0-9a-f]{32}$/.test(p.nonce)||input.length>32768)throw Error('Invalid encrypted response');
 for(let offset=0,block=0;offset<input.length;offset+=64,block++){
  const stream=hmac(key,[p.streamDomain||'SYHM-STREAM-v1',p.boot,p.sid,p.nonce,String(block)].join('\n'));
  for(let i=0;i<64&&offset+i<input.length;i++)out[offset+i]=input[offset+i]^stream[i];
 }
 return out;
}
function seal(key,value,p){
 const keys=responseKeys(key),cipher=hex(streamXor(keys.enc,value,p));
 const tag=hex(hmac(keys.mac,['SYHM-RESPONSE-v1',p.boot,p.sid,p.nonce,cipher].join('\n')));
 return {v:1,sid:p.sid,nonce:p.nonce,cipher,tag};
}
function open(key,envelope,p){
 if(envelope?.v!==1||envelope.sid!==p.sid||typeof envelope.cipher!=='string'||envelope.cipher.length>65536||typeof envelope.tag!=='string')throw Error('Invalid encrypted response');
 const keys=responseKeys(key),signed=['SYHM-RESPONSE-v1',p.boot,p.sid,envelope.nonce,envelope.cipher].join('\n');
 if(!equal(hmac(keys.mac,signed),unhex(envelope.tag)))throw Error('Response authentication failed');
 return streamXor(keys.enc,unhex(envelope.cipher),{...p,nonce:envelope.nonce});
}
function sealBody(key,value,p){
 if(bytes(value).length>8192)throw Error('Request body too large');
 const keys=responseKeys(key),cipher=hex(streamXor(keys.enc,value,{...p,streamDomain:'SYHM-REQUESTSTREAM-v1'}));
 const tag=hex(hmac(keys.mac,['SYHM-REQUESTBODY-v1',p.boot,p.sid,p.nonce,cipher].join('\n')));
 return {v:1,sid:p.sid,nonce:p.nonce,cipher,tag};
}
function openBody(key,envelope,p){
 if(envelope?.v!==1||envelope.sid!==p.sid||typeof envelope.cipher!=='string'||envelope.cipher.length>16384||typeof envelope.tag!=='string')throw Error('Invalid request envelope');
 const keys=responseKeys(key),signed=['SYHM-REQUESTBODY-v1',p.boot,p.sid,envelope.nonce,envelope.cipher].join('\n');
 if(!equal(hmac(keys.mac,signed),unhex(envelope.tag)))throw Error('Request body authentication failed');
 return streamXor(keys.enc,unhex(envelope.cipher),{...p,nonce:envelope.nonce,streamDomain:'SYHM-REQUESTSTREAM-v1'});
}
const api={sha512,hmac,bytes,hex,unhex,concat,randomHex,verifier,context,login,sign,equal,responseKeys,seal,open,sealBody,openBody};
root.SYHMAuth=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:window);
