import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:net';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const port=Number(process.env.OPENCLAW_TEAM_CONSOLE_PORT??18522);
if(!Number.isSafeInteger(port)||port<1024||port>65535||port===18521)throw Error('isolated_port_required');
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
const db=new DatabaseSync(':memory:');
try{db.exec('CREATE TABLE probe(id INTEGER PRIMARY KEY)');db.prepare('INSERT INTO probe VALUES (?)').run(1);if(db.prepare('SELECT id FROM probe').get().id!==1)throw Error('sqlite_probe_failed');}finally{db.close();}
const server=createServer();
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
console.log(JSON.stringify({state:'preflight_passed',commit:git('rev-parse','HEAD'),clean:git('status','--porcelain')==='',node:process.version,sqlite:true,loopbackPort:port,portAvailableAtProbe:true,installed:false,liveProviderVerified:false}));
