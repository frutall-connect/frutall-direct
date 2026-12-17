import { NextResponse } from 'next/server'
export const runtime = 'nodejs'
export async function POST(req: Request) {
 const token = req.headers.get('authorization')?.replace(/^Bearer /, '')
 const url = process.env.NEXT_PUBLIC_SUPABASE_URL
 const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
 if (!token || !url || !anon) return NextResponse.json({error:'Sin sesión'}, {status:401})
 const authHeaders = { apikey: anon, Authorization: 'Bearer '+token }
 const permiso = await fetch(url+'/rest/v1/rpc/h360_catalogo_sugerencias', {method:'POST',
  headers:{...authHeaders,'Content-Type':'application/json'},body:'{}',cache:'no-store'})
 if (!permiso.ok) return NextResponse.json({error:'Productor sin autorización'}, {status:403})
 const catalogo = await permiso.json() as {producto:string;variedad:string}[]
 if (!process.env.OPENAI_API_KEY || process.env.H360_IA_ACTIVA !== 'true')
  return NextResponse.json({error:'Reconocimiento IA todavía no activado'}, {status:503})
 if (Number(req.headers.get('content-length') || 0)>3500000) return NextResponse.json({error:'Foto demasiado grande'}, {status:413})
 let file: FormDataEntryValue | null
 try { file=(await req.formData()).get('foto') } catch { return NextResponse.json({error:'Foto inválida'}, {status:400}) }
 if (!(file instanceof File) || !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>3145728)
  return NextResponse.json({error:'Usa JPG, PNG o WebP de hasta 3 MB'}, {status:400})
 const imagen='data:'+file.type+';base64,'+Buffer.from(await file.arrayBuffer()).toString('base64')
 const nombres=[...new Set(catalogo.map(c=>c.producto))]
 try {
  const res=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{
   Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'
  },body:JSON.stringify({model:process.env.H360_MODELO_IA || 'gpt-4.1-mini',store:false,
   input:[{role:'user',content:[{type:'input_text',text:'Identifica el producto hortofrutícola de la foto. Elige únicamente un nombre de esta lista o cadena vacía si no estás seguro: '+JSON.stringify(nombres)+'. No deduzcas la variedad por apariencia.'},
   {type:'input_image',image_url:imagen}]}],text:{format:{type:'json_schema',name:'producto',strict:true,
   schema:{type:'object',properties:{producto:{type:'string'}},required:['producto'],additionalProperties:false}}}})})
  if (!res.ok) throw new Error('Servicio no disponible')
  const json=await res.json()
  const texto=json.output?.flatMap((o:{content?:{type:string;text?:string}[]})=>o.content||[])
   .find((c:{type:string})=>c.type==='output_text')?.text
  const elegido=JSON.parse(texto || '{}').producto
  const producto=nombres.includes(elegido)?elegido:''
  return NextResponse.json({producto,variedades:catalogo.filter(c=>c.producto===producto && c.variedad).map(c=>c.variedad)})
 } catch { return NextResponse.json({error:'No se pudo reconocer la foto'}, {status:502}) }
}
