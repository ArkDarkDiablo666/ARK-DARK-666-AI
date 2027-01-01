import {feed103} from '../../lib/evolution-feed-v103.js';
export async function onRequest({request,env}){return feed103(request,env);}
