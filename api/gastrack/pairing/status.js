import { getSession } from "../../lib/auth.js";
import { getSql } from "../../lib/db.js";
export default async function handler(req,res){
 res.setHeader('Access-Control-Allow-Origin','*');
 res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
 res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');
 res.setHeader("Cache-Control","no-store");
 if(req.method==="OPTIONS") return res.status(204).end();
 if(req.method!=="GET") return res.status(405).json({ok:false,error:"Método no permitido"});
 if(!getSession(req)) return res.status(401).json({ok:false,error:"Sesión de administrador requerida"});
 try{
  const sql=await getSql();
  await sql`CREATE TABLE IF NOT EXISTS gastrack_devices (id BIGSERIAL PRIMARY KEY, repartidor_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, device_name TEXT DEFAULT '', active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_seen_at TIMESTAMPTZ)`;
  const r=await sql`SELECT repartidor_id,device_name,created_at,last_seen_at FROM gastrack_devices WHERE active=TRUE ORDER BY repartidor_id`;
  return res.status(200).json({ok:true,data:r.rows});
 }catch(e){console.error("PAIRING STATUS",e);return res.status(503).json({ok:false,error:"No se pudo consultar la vinculación"});}
}