// A remote-only listener is reached via the local Tailscale Serve proxy.
// It is never bound to a LAN or tailnet address and never falls back to
// accepting an unauthenticated localhost Host on this listener.
const loopback=new Set(['127.0.0.1','::1','::ffff:127.0.0.1']);
export function createTeamTailnetAccess({hostname,ownerLogin,httpsPort=443}){
 if(!Number.isInteger(httpsPort)||httpsPort<1||httpsPort>65535||typeof hostname!=='string'||hostname.length>253||!/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+ts\.net$/.test(hostname)||
    typeof ownerLogin!=='string'||!/^[-a-z0-9_.+]+@[-a-z0-9.]+$/i.test(ownerLogin)||ownerLogin.length>254)
  throw Error('invalid_team_tailnet_access');
 const hostNamePort=hostname+':'+httpsPort;
 const origin='https://'+(httpsPort===443?hostname:hostNamePort);
 return {
  origin,
  allows(req){
   const host=req.headers.host, login=req.headers['tailscale-user-login'];
   return loopback.has(req.socket.remoteAddress)&&(host===hostNamePort||(httpsPort===443&&host===hostname))&&
    typeof login==='string'&&login.toLowerCase()===ownerLogin.toLowerCase();
  }
 };
}
