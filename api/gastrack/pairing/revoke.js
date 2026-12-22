import { getSession } from "../../lib/auth.js";
import { getSql } from "../../lib/db.js";
export default async function handler(req,res){
 res.setHeader('Access-Control-Allow-Origin','*');
 res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
 res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');
 res.setHeader("Cache-Control","no-store");
 if(req.method==="OPTIONS") return res.status(204).end();
 if(req.method!=="POST") return res.status(405).json({ok:false,error:"Método no permitido"});
 if(!getSession(req)) return res.status(401).json({ok:false,error:"Sesión de administrador requerida"});
 try{
  const body=typeof req.body==="string"?JSON.parse(req.body):req.body||{};
  const rep=String(body.repartidor_id||"").trim();
  if(!rep) return res.status(400).json({ok:false,error:"Falta el repartidor"});
  const sql=await getSql();
  await sql`CREATE TABLE IF NOT EXISTS gastrack_devices (id BIGSERIAL PRIMARY KEY, repartidor_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, device_name TEXT DEFAULT '', active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_seen_at TIMESTAMPTZ)`;
  await sql`UPDATE gastrack_devices SET active=FALSE WHERE repartidor_id=${rep} AND active=TRUE`;
  return res.status(200).json({ok:true});
 }catch(e){console.error("PAIRING REVOKE",e);return res.status(503).json({ok:false,error:"No se pudo revocar el celular"});}
}