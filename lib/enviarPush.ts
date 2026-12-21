import { createPrivateKey, sign, createECDH, hkdfSync, randomBytes, createCipheriv } from 'node:crypto'
import { endpointPermitido } from './pushConnectServidor'

// Cifrado aes128gcm para Web Push (RFC 8291 y RFC 8188).
export async function enviarPush(endpoint:string, claveUsuario:string, authUsuario:string) {
 if(!endpointPermitido(endpoint)) throw new Error('Destino inválido')
 const pub=process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || ''
 const priv=process.env.VAPID_PRIVATE_KEY || ''
 const subject=process.env.VAPID_SUBJECT || ''
 const p=Buffer.from(pub,'base64url'), d=Buffer.from(priv,'base64url')
 if(p.length!==65 || p[0]!==4 || d.length!==32 || !/^(mailto:|https:\/\/)/.test(subject)) throw new Error('VAPID sin configurar')
 const key=createPrivateKey({key:{kty:'EC',crv:'P-256',x:p.subarray(1,33).toString('base64url'),y:p.subarray(33).toString('base64url'),d:d.toString('base64url')},format:'jwk'})
 const enc=(v:unknown)=>Buffer.from(JSON.stringify(v)).toString('base64url')
 const unsigned=enc({typ:'JWT',alg:'ES256'})+'.'+enc({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,sub:subject})
 const jwt=unsigned+'.'+sign('sha256',Buffer.from(unsigned),{key,dsaEncoding:'ieee-p1363'}).toString('base64url')
 const ua=Buffer.from(claveUsuario,'base64url'), auth=Buffer.from(authUsuario,'base64url')
 if(ua.length!==65 || ua[0]!==4 || auth.length!==16) throw new Error('Suscripción inválida')
 const ec=createECDH('prime256v1'), servidor=ec.generateKeys(), secreto=ec.computeSecret(ua)
 const hk=(key:Buffer,salt:Buffer,info:Buffer,n:number)=>Buffer.from(hkdfSync('sha256',key,salt,info,n))
 const ikm=hk(secreto,auth,Buffer.concat([Buffer.from('WebPush: info\0'),ua,servidor]),32)
 const salt=randomBytes(16)
 const cek=hk(ikm,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16)
 const nonce=hk(ikm,salt,Buffer.from('Content-Encoding: nonce\0'),12)
 const cipher=createCipheriv('aes-128-gcm',cek,nonce)
 const payload=Buffer.concat([Buffer.from(JSON.stringify({title:'Hortofrut360 Connect',body:'Tienes una novedad en Connect.',url:'/connect'})),Buffer.from([2])])
 const encrypted=Buffer.concat([cipher.update(payload),cipher.final(),cipher.getAuthTag()])
 const size=Buffer.alloc(5); size.writeUInt32BE(4096,0); size[4]=servidor.length
 const body=Buffer.concat([salt,size,servidor,encrypted])
 const response=await fetch(endpoint,{method:'POST',redirect:'error',headers:{Authorization:'vapid t='+jwt+', k='+pub,TTL:'3600',Urgency:'normal','Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream'},body,signal:AbortSignal.timeout(8000)})
 if(!response.ok) throw Object.assign(new Error('Servicio push rechazó el envío'),{statusCode:response.status})
}
