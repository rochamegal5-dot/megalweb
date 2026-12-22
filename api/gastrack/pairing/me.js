import crypto from "node:crypto";
import { getSql } from "../../lib/db.js";
export default async function handler(req,res){
 res.setHeader('Access-Control-Allow-Origin','*');
 res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
 res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');
 res.setHeader("Cache-Control","no-store");
 if(req.method==="OPTIONS") return res.status(204).end();
 if(req.method!=="GET") return res.status(405).json({ok:false,error:"Método no permitido"});
 const h=String(req.headers.authorization||"");
 const token=h.startsWith("Bearer ")?h.slice(7).trim():"";
 if(!token) return res.status(401).json({ok:false,error:"Celular no vinculado"});
 try{
  const sql=await getSql();
  const hash=crypto.createHash("sha256").update(token).digest("hex");
  const r=await sql`SELECT d.repartidor_id,r.nombre FROM gastrack_devices d LEFT JOIN repartidores r ON r.id=d.repartidor_id WHERE d.token_hash=${hash} AND d.active=TRUE LIMIT 1`;
  if(!r.rows.length) return res.status(401).json({ok:false,error:"Autorización vencida o revocada"});
  await sql`UPDATE gastrack_devices SET last_seen_at=NOW() WHERE token_hash=${hash} AND active=TRUE`;
  return res.status(200).json({ok:true,repartidor_id:r.rows[0].repartidor_id,nombre:r.rows[0].nombre||"Repartidor"});
 }catch(e){console.error("PAIRING ME",e);return res.status(503).json({ok:false,error:"No se pudo validar el celular"});}
}