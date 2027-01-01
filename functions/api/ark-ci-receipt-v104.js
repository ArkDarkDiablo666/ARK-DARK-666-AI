import {receive104} from '../../lib/operations-v104.js';
import {boundedBytes} from '../../lib/ark-data-service-v74.js';
export async function onRequest({request,env}){return receive104(request,env,boundedBytes);}
