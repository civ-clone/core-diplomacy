"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Lapsed = void 0;
const Resolution_1 = require("./Resolution");
/**
 * A deal was accepted but couldn't be carried out, so nothing was. It is neither an `Accept` nor a `Decline`, and no
 *  rule for answers hears of it (`Resolved`, `Accepted`, `Declined`), as any of them could take it for a refusal.
 */
class Lapsed extends Resolution_1.default {
}
exports.Lapsed = Lapsed;
exports.default = Lapsed;
//# sourceMappingURL=Lapsed.js.map