"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Accept = void 0;
const RuleRegistry_1 = require("@civ-clone/core-rule/RuleRegistry");
const Resolution_1 = require("./Resolution");
/**
 * Agrees to a proposal. Where that put a deal, the player may settle on another (`deal`) than was asked: asked for gold,
 *  one may give an advance.
 */
class Accept extends Resolution_1.default {
    constructor(by, proposal, ruleRegistry = RuleRegistry_1.instance, deal = null) {
        super(by, proposal, ruleRegistry);
        this._deal = deal;
    }
    /** The deal settled on in place of the one put, or `null` where it is that one. Missing from an older saved game. */
    deal() {
        var _a;
        return (_a = this._deal) !== null && _a !== void 0 ? _a : null;
    }
}
exports.Accept = Accept;
exports.default = Accept;
//# sourceMappingURL=Accept.js.map