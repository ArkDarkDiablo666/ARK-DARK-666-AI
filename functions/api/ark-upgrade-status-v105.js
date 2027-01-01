import {receive105} from '../../lib/upgrade-status-v105.js';
import {boundedBytes} from '../../lib/ark-data-service-v74.js';
export async function onRequest({request,env}){return receive105(request,env,boundedBytes);}
