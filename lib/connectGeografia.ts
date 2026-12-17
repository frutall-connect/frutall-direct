export const zonas = [
 {nombre:'Vegas Altas del Guadiana',lat:38.94,lon:-5.86,municipios:['Don Benito','Villanueva de la Serena','Santa Amalia','Valdivia']},
 {nombre:'Vegas Bajas del Guadiana',lat:38.90,lon:-6.72,municipios:['Montijo','Puebla de la Calzada','Talavera la Real','Guadiana']},
 {nombre:'Tierra de Barros',lat:38.57,lon:-6.41,municipios:['Almendralejo','Villafranca de los Barros','Aceuchal','Fuente del Maestre']},
 {nombre:'Mérida y entorno',lat:38.92,lon:-6.34,municipios:['Mérida','Arroyo de San Serván','Calamonte','Trujillanos']},
 {nombre: 'La Serena',lat:38.86,lon:-5.55,municipios:['Castuera','Cabeza del Buey','Monterrubio de la Serena']},
 {nombre:'La Siberia',lat:39.08,lon:-5.22,municipios:['Herrera del Duque','Talarrubias','Puebla de Alcocer']},
 {nombre:'Zafra-Río Bodión',lat:38.43,lon:-6.42,municipios:['Zafra','Los Santos de Maimona','Fuente de Cantos']},
 {nombre:'Tentudía',lat:38.13,lon:-6.34,municipios:['Monesterio','Calera de León','Bienvenida']},
 {nombre:'Jerez-Sierra Suroeste',lat:38.32,lon:-6.77,municipios:['Jerez de los Caballeros','Oliva de la Frontera','Fregenal de la Sierra']},
 {nombre:'Badajoz y entorno',lat:38.88,lon:-6.97,municipios:['Badajoz','Alburquerque','La Albuera']}
]
export function normalizar(s:string) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim() }
export function zonaDe(s:string) {
 const n=normalizar(s)
 return zonas.find(z=>normalizar(z.nombre)===n || z.municipios.some(m=>normalizar(m)===n))
}
export function distancia(a:typeof zonas[number],b:typeof zonas[number]) {
 if(a===b) return 0
 const rad=(v:number)=>v*Math.PI/180
 const dlat=rad(b.lat-a.lat),dlon=rad(b.lon-a.lon)
 const h=Math.sin(dlat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dlon/2)**2
 return Math.round(6371*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h)))
}
