/* GET /share/milestones/<signed token>.svg|png — Case File Card for a verified
 * Investigator Passport milestone its owner chose to share. The token is
 * checked before any read and the tier is re-checked against stored records. */
import {shareCardRoute} from '../../../src/share-card-route.js';
import {loadMilestoneCard} from '../../../src/share-card-milestone.js';
import {MILESTONE_TOKEN} from '../../../src/share-card.js';
export const onRequestGet=shareCardRoute({prefix:'milestones',idPattern:MILESTONE_TOKEN,load:loadMilestoneCard});
