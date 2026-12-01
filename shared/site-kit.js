/* Browser globals for classic game scripts. Load this module before them. */
import {chicagoDate,msUntilNextChicagoDate,formatCountdown} from "./chicago-date.js";
import {readProfileKey,fetchRetryingUnauthorized} from "./profile-fetch.js";
import {pruneArcadeStorage} from "./storage-prune.js";
import {recordGuestWin,readGuestStreak} from "./guest-streak.js";
globalThis.deepCutsChicagoDate=chicagoDate;
globalThis.deepCutsMsUntilChicagoMidnight=msUntilNextChicagoDate;
globalThis.deepCutsFormatCountdown=formatCountdown;
globalThis.deepCutsReadProfileKey=readProfileKey;
globalThis.deepCutsFetchRetry=fetchRetryingUnauthorized;
globalThis.deepCutsPruneStorage=pruneArcadeStorage;
globalThis.deepCutsRecordGuestWin=recordGuestWin;
globalThis.deepCutsReadGuestStreak=readGuestStreak;
