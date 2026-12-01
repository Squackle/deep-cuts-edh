/* GET /share/decks/<deck id>.svg|.png — Case File Card for a published
 * community deck. Reads only title, commander, version and author handle. */
import {shareCardRoute} from '../../../src/share-card-route.js';
import {loadDeckCard} from '../../../src/share-card-community.js';
import {DECK_ID} from '../../../src/share-card.js';
export const onRequestGet=shareCardRoute({prefix:'decks',idPattern:DECK_ID,load:loadDeckCard});
