import {createConsoleServer} from '../console/http-server.mjs'
import {createChat} from '../console/local-chat.mjs'
const {server}=createConsoleServer({diagnostics:{record(){}}},{port:18520,chat:await createChat()})
server.listen(18520,'127.0.0.1')
