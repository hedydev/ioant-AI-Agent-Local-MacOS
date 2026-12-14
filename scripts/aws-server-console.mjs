// Independent loopback module; does not restart the existing Web/Tunnel.
import {createConsoleServer} from '../console/http-server.mjs';
const service={diagnostics:{record(){},async flush(){}},listeners:new Set(),snapshot:{},async refresh(){return {};}};
const {server}=createConsoleServer(service,{port:18519,awsScheduling:true});
server.listen(18519,'127.0.0.1');
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(()=>process.exit(0)));
