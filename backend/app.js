import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import {rateLimit} from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import {createAuth,publicUser} from './auth.js';
import {categories,covers} from './content.js';

const wrap=fn=>(req,res,next)=>Promise.resolve().then(()=>fn(req,res,next)).catch(next);
const fail=(status,message)=>Object.assign(Error(message),{status});
const clean=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const emailValid=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const passwordValid=v=>typeof v==='string'&&v.length>=8&&Buffer.byteLength(v)<=72;
const postSelect=`SELECT p.id,p.user_id AS userId,p.title,p.excerpt,p.body,p.category,p.cover,p.tags,p.status,p.created_at AS createdAt,p.updated_at AS updatedAt,p.published_at AS publishedAt,COALESCE(u.name,p.sample_author) AS author,
 (SELECT COUNT(*) FROM likes WHERE post_id=p.id) AS likes,
 (SELECT COUNT(*) FROM comments WHERE post_id=p.id) AS comments
 FROM posts p LEFT JOIN users u ON u.id=p.user_id`;
function input(body){
 const title=clean(body?.title,120),excerpt=clean(body?.excerpt,240),content=clean(body?.body,20000),category=body?.category,cover=body?.cover,status=body?.status,tags=clean(body?.tags,120).split(',').map(t=>t.trim()).filter(Boolean).slice(0,6).join(',');
 if(!title||!categories.includes(category)||!covers.includes(cover)||!['draft','published'].includes(status)|| (status==='published'&&(!excerpt||!content)))throw fail(400,'Enter a title, category and cover. Published stories also require a summary and story text.');
 return {title,excerpt,body:content,category,cover,status,tags};
}
export function createApp(db,secret,{secureCookies=false,staticDir=path.resolve('frontend/dist'),trustProxy=false}={}){
 const app=express();app.disable('x-powered-by');if(trustProxy)app.set('trust proxy',1);
 app.use((req,res,next)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');
  if(req.path.startsWith('/api/')){res.setHeader('Cache-Control','no-store');if(['POST','PUT','PATCH','DELETE'].includes(req.method)&&!req.is('application/json'))return res.status(415).json({error:'Use application/json.'});}
  next();
 });
 app.use(express.json({limit:'128kb'}));app.use(cookieParser());
 const auth=createAuth(db,secret,secureCookies);
 const limit=rateLimit({windowMs:15*60*1000,limit:35,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'Too many authentication attempts. Please try again later.'}});
 const writeLimit=rateLimit({windowMs:60*1000,limit:100,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'Too many requests. Please try again shortly.'}});
 const find=id=>Number.isSafeInteger(Number(id))&&db.prepare(postSelect+' WHERE p.id=?').get(Number(id));
 const published=id=>{const p=find(id);if(!p||p.status!=='published')throw fail(404,'Story not found.');return p;};
 const owned=(id,user)=>{const p=find(id);if(!p||p.userId!==user)throw fail(404,'Story not found in your workspace.');return p;};
 const view=(p,u,full=false)=>{const {body,...summary}=p;return {...summary,...(full?{body}:{}),tags:p.tags?p.tags.split(','):[],readingTime:Math.max(1,Math.ceil(body.trim().split(/\s+/).length/200)),liked:!!(u&&db.prepare('SELECT 1 FROM likes WHERE post_id=? AND user_id=?').get(p.id,u.id)),saved:!!(u&&db.prepare('SELECT 1 FROM bookmarks WHERE post_id=? AND user_id=?').get(p.id,u.id))};};
 app.get('/api/health',(req,res)=>res.json({status:'ok'}));
 app.post('/api/auth/register',limit,wrap(async(req,res)=>{
  const name=clean(req.body?.name,80),email=clean(req.body?.email,254).toLowerCase(),password=req.body?.password;
  if(!name||!emailValid(email)||!passwordValid(password))throw fail(400,'Enter a name, valid email and a password of at least 8 characters (maximum 72 bytes).');
  if(db.prepare('SELECT id FROM users WHERE email=?').get(email))throw fail(409,'This email is already registered.');
  let id;try{id=Number(db.prepare('INSERT INTO users(name,email,password_hash) VALUES(?,?,?)').run(name,email,await bcrypt.hash(password,12)).lastInsertRowid);}catch(e){if(/UNIQUE constraint/i.test(e.message))throw fail(409,'This email is already registered.');throw e;}
  const user={id,name,email};auth.setSession(res,user);res.status(201).json({user});
 }));
 app.post('/api/auth/login',limit,wrap(async(req,res)=>{
  const email=clean(req.body?.email,254).toLowerCase(),password=req.body?.password;
  const user=emailValid(email)&&passwordValid(password)?db.prepare('SELECT * FROM users WHERE email=?').get(email):null;
  if(!user||!await bcrypt.compare(password,user.password_hash))throw fail(401,'Incorrect email or password.');
  auth.setSession(res,user);res.json({user:publicUser(user)});
 }));
 app.get('/api/auth/me',(req,res)=>res.json({user:auth.currentUser(req)}));
 app.post('/api/auth/logout',(req,res)=>{auth.clearSession(res);res.json({ok:true});});
 app.get('/api/posts',(req,res)=>{const u=auth.currentUser(req);res.json({posts:db.prepare(postSelect+" WHERE p.status='published' ORDER BY p.published_at DESC,p.id DESC").all().map(p=>view(p,u)),categories,covers});});
 app.get('/api/posts/:id',wrap((req,res)=>{
  const p=published(req.params.id),u=auth.currentUser(req);
  const comments=db.prepare('SELECT c.id,c.user_id AS userId,c.body,c.created_at AS createdAt,u.name AS author FROM comments c JOIN users u ON u.id=c.user_id WHERE c.post_id=? ORDER BY c.id DESC').all(p.id);
  res.json({post:view(p,u,true),comments});
 }));
 app.post('/api/posts/:id/like',auth.requireUser,writeLimit,wrap((req,res)=>{
  const p=published(req.params.id),id=req.user.id;
  if(db.prepare('SELECT 1 FROM likes WHERE post_id=? AND user_id=?').get(p.id,id))db.prepare('DELETE FROM likes WHERE post_id=? AND user_id=?').run(p.id,id);
  else db.prepare('INSERT INTO likes VALUES(?,?)').run(p.id,id);
  res.json({post:view(find(p.id),req.user)});
 }));
 app.post('/api/posts/:id/save',auth.requireUser,writeLimit,wrap((req,res)=>{
  const p=published(req.params.id),id=req.user.id;
  if(db.prepare('SELECT 1 FROM bookmarks WHERE post_id=? AND user_id=?').get(p.id,id))db.prepare('DELETE FROM bookmarks WHERE post_id=? AND user_id=?').run(p.id,id);
  else db.prepare('INSERT INTO bookmarks VALUES(?,?)').run(p.id,id);
  res.json({post:view(find(p.id),req.user)});
 }));
 app.get('/api/saved',auth.requireUser,(req,res)=>res.json({posts:db.prepare(postSelect+" JOIN bookmarks b ON b.post_id=p.id WHERE b.user_id=? AND p.status='published' ORDER BY p.published_at DESC").all(req.user.id).map(p=>view(p,req.user))}));
 app.post('/api/posts/:id/comments',auth.requireUser,writeLimit,wrap((req,res)=>{
  const p=published(req.params.id),body=clean(req.body?.body,1000);if(!body)throw fail(400,'Write a comment first.');
  const id=Number(db.prepare('INSERT INTO comments(post_id,user_id,body) VALUES(?,?,?)').run(p.id,req.user.id,body).lastInsertRowid);res.status(201).json({id});
 }));
 app.delete('/api/comments/:id',auth.requireUser,writeLimit,wrap((req,res)=>{
  const c=db.prepare('SELECT c.*,p.user_id AS owner FROM comments c JOIN posts p ON p.id=c.post_id WHERE c.id=?').get(Number(req.params.id));
  if(!c||(c.user_id!==req.user.id&&c.owner!==req.user.id))throw fail(404,'Comment not found.');
  db.prepare('DELETE FROM comments WHERE id=?').run(c.id);res.json({ok:true});
 }));
 app.get('/api/my/posts',auth.requireUser,(req,res)=>res.json({posts:db.prepare(postSelect+' WHERE p.user_id=? ORDER BY p.updated_at DESC,p.id DESC').all(req.user.id).map(p=>view(p,req.user))}));
 app.get('/api/my/posts/:id',auth.requireUser,wrap((req,res)=>res.json({post:view(owned(req.params.id,req.user.id),req.user,true)})));
 app.post('/api/my/posts',auth.requireUser,writeLimit,wrap((req,res)=>{
  const p=input(req.body);const id=Number(db.prepare("INSERT INTO posts(user_id,title,excerpt,body,category,cover,tags,status,published_at) VALUES(?,?,?,?,?,?,?,?,CASE WHEN ?='published' THEN CURRENT_TIMESTAMP ELSE NULL END)").run(req.user.id,p.title,p.excerpt,p.body,p.category,p.cover,p.tags,p.status,p.status).lastInsertRowid);
  res.status(201).json({post:view(find(id),req.user,true)});
 }));
 app.put('/api/my/posts/:id',auth.requireUser,writeLimit,wrap((req,res)=>{
  const old=owned(req.params.id,req.user.id),p=input(req.body);
  db.prepare("UPDATE posts SET title=?,excerpt=?,body=?,category=?,cover=?,tags=?,status=?,updated_at=CURRENT_TIMESTAMP,published_at=CASE WHEN ?='published' THEN COALESCE(published_at,CURRENT_TIMESTAMP) ELSE NULL END WHERE id=? AND user_id=?").run(p.title,p.excerpt,p.body,p.category,p.cover,p.tags,p.status,p.status,old.id,req.user.id);
  res.json({post:view(find(old.id),req.user,true)});
 }));
 app.delete('/api/my/posts/:id',auth.requireUser,writeLimit,wrap((req,res)=>{const p=owned(req.params.id,req.user.id);db.prepare('DELETE FROM posts WHERE id=?').run(p.id);res.json({ok:true});}));
 app.get('/api/authors/:id',wrap((req,res)=>{
  const author=db.prepare('SELECT id,name,bio,created_at AS joinedAt FROM users WHERE id=?').get(Number(req.params.id));if(!author)throw fail(404,'Author not found.');
  const posts=db.prepare(postSelect+" WHERE p.user_id=? AND p.status='published' ORDER BY p.published_at DESC").all(author.id).map(p=>view(p,auth.currentUser(req)));
  res.json({author,posts});
 }));
 app.get('/api/my/profile',auth.requireUser,(req,res)=>res.json({profile:db.prepare('SELECT id,name,email,bio FROM users WHERE id=?').get(req.user.id)}));
 app.put('/api/my/profile',auth.requireUser,writeLimit,wrap((req,res)=>{
  const name=clean(req.body?.name,80),bio=clean(req.body?.bio,300);if(!name)throw fail(400,'Name is required.');db.prepare('UPDATE users SET name=?,bio=? WHERE id=?').run(name,bio,req.user.id);res.json({user:{...req.user,name}});
 }));
 app.use('/api',(req,res)=>res.status(404).json({error:'API route not found.'}));
 if(fs.existsSync(path.join(staticDir,'index.html'))){app.use(express.static(staticDir));app.get('*',(req,res)=>res.sendFile(path.join(staticDir,'index.html')));}
 else app.get('/',(req,res)=>res.type('text').send('BlogSpace API is ready. Run npm run build, then restart the server, or use npm run dev.'));
 app.use((err,req,res,next)=>{if(res.headersSent)return next(err);const status=err.status||500;if(status>=500)console.error(err);res.status(status).json({error:status>=500?'Something went wrong. Please try again.':err.message});});
 return app;
}
