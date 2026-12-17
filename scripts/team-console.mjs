import {createConsoleServer} from '../console/http-server.mjs'
const {server}=createConsoleServer({diagnostics:{record(){}}},{port:18521,team:true})
server.listen(18521,'127.0.0.1')
