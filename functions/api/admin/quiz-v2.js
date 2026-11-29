import {verifyGoogle,isAdmin} from '../../../lib/auth.js';
import {userFromAdminCookie} from '../../../lib/admin-session.js';
import {handleQuiz} from '../../../lib/ark-quiz-v2.mjs';
export const onRequest=ctx=>handleQuiz(ctx,{verify:verifyGoogle,isAdmin,adminCookie:userFromAdminCookie},true);
