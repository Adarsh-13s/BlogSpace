import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {samples} from './content.js';

export function openDatabase(file=process.env.SQLITE_FILE||path.resolve('data/blogspace.sqlite')){
 if(file!==':memory:')fs.mkdirSync(path.dirname(path.resolve(file)),{recursive:true});
 const db=new DatabaseSync(file);
 db.exec(`
 PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,bio TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,sample_author TEXT,title TEXT NOT NULL,excerpt TEXT NOT NULL,body TEXT NOT NULL,category TEXT NOT NULL,cover TEXT NOT NULL,tags TEXT NOT NULL DEFAULT '',status TEXT NOT NULL CHECK(status IN ('draft','published')),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,published_at TEXT);
 CREATE TABLE IF NOT EXISTS likes(post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,PRIMARY KEY(post_id,user_id));
 CREATE TABLE IF NOT EXISTS bookmarks(post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,PRIMARY KEY(post_id,user_id));
 CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY AUTOINCREMENT,post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE IF NOT EXISTS settings(name TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS post_owner ON posts(user_id);
 CREATE INDEX IF NOT EXISTS post_public ON posts(status,published_at);
 CREATE INDEX IF NOT EXISTS post_comments ON comments(post_id);
 `);
 if(!db.prepare("SELECT 1 FROM settings WHERE name='seeded'").get()){
  db.exec('BEGIN IMMEDIATE');
  try{
   const insert=db.prepare("INSERT INTO posts(sample_author,title,excerpt,body,category,cover,tags,status,published_at) VALUES(?,?,?,?,?,?,?,'published',?)");
   samples.forEach((s,i)=>insert.run(s.author,s.title,s.excerpt,s.body,s.category,s.cover,s.tags,new Date(Date.now()-i*86400000).toISOString().replace('T',' ').slice(0,19)));
   db.prepare("INSERT INTO settings VALUES('seeded','1')").run();db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 return db;
}
