/* GET /share/challenges/<challenge id>.svg|.png — Case File Card for an ACTIVE
 * Rescue Challenge. Closed challenges 404. Featured-case titles come from
 * publicChallenge(), never from stored or client text. */
import {shareCardRoute} from '../../../src/share-card-route.js';
import {loadChallengeCard} from '../../../src/share-card-community.js';
import {CHALLENGE_ID} from '../../../src/share-card.js';
export const onRequestGet=shareCardRoute({prefix:'challenges',idPattern:CHALLENGE_ID,load:loadChallengeCard});
