import crypto from "node:crypto";
import { getSql } from "../../lib/db.js";
export default async function handler(req,res){
 res.setHeader('Access-Control-Allow-Origin','*');
 res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
 res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');
 res.setHeader("Cache-Control","no-store");
 if(req.method==="OPTIONS") return res.status(204).end();
 if(req.method!=="POST") return res.status(405).json({ok:false,error:"Método no permitido"});
 try{
  const body=typeof req.body==="string"?JSON.parse(req.body):req.body||{};
  const code=String(body.code||"").trim().toUpperCase();
  const device=String(body.device_name||"Android").slice(0,100);
  if(!/^[A-F0-9]{10}$/.test(code)) return res.status(400).json({ok:false,error:"Código inválido"});
  const sql=await getSql();
  await sql`CREATE TABLE IF NOT EXISTS gastrack_pairing_codes (id BIGSERIAL PRIMARY KEY, repartidor_id TEXT NOT NULL, code_hash TEXT NOT NULL UNIQUE, expires_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
  await sql`CREATE TABLE IF NOT EXISTS gastrack_devices (id BIGSERIAL PRIMARY KEY, repartidor_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, device_name TEXT DEFAULT '', active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_seen_at TIMESTAMPTZ)`;
  const hash=crypto.createHash("sha256").update(code).digest("hex");
  const token=crypto.randomBytes(32).toString("base64url");
  const tokenHash=crypto.createHash("sha256").update(token).digest("hex");
  const result=await sql.begin(async tx=>{
   const rows=await tx`SELECT id,repartidor_id FROM gastrack_pairing_codes WHERE code_hash=${hash} AND used_at IS NULL AND expires_at>NOW() FOR UPDATE`;
   if(!rows.rows.length) return null;
   const rep=rows.rows[0].repartidor_id;
   await tx`UPDATE gastrack_pairing_codes SET used_at=NOW() WHERE id=${rows.rows[0].id} AND used_at IS NULL`;
   await tx`UPDATE gastrack_devices SET active=FALSE WHERE repartidor_id=${rep}`;
   await tx`INSERT INTO gastrack_devices (repartidor_id,token_hash,device_name) VALUES (${rep},${tokenHash},${device})`;
   return {repartidor_id:rep};
  });
  if(!result) return res.status(400).json({ok:false,error:"Código vencido o ya utilizado"});
  return res.status(200).json({ok:true,token,repartidor_id:result.repartidor_id});
 }catch(e){console.error("PAIRING ACTIVATE",e);return res.status(503).json({ok:false,error:"No se pudo vincular el celular"});}
}