"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProposeDeal = void 0;
const settle_1 = require("@civ-clone/core-deal/settle");
const Proposal_1 = require("./Proposal");
const RuleRegistry_1 = require("@civ-clone/core-rule/RuleRegistry");
const Accept_1 = require("../Proposal/Accept");
const BeforeCarriedOut_1 = require("../Rules/Proposal/BeforeCarriedOut");
const Lapsed_1 = require("../Proposal/Lapsed");
const carryOut_1 = require("@civ-clone/core-deal/carryOut");
// The answer each proposal is being settled for, and how that comes out. Not saved: a meeting ends in the turn it starts.
const settling = new WeakMap();
/**
 * Puts a deal to the other player. Accepted, its terms are carried out before the `Resolved` rules run, so those say
 *  what the answer means, not what is given.
 *
 * It can have no deal, as one in a game saved before there were any has none, and is then like any other proposal.
 */
class ProposeDeal extends Proposal_1.Proposal {
    constructor(deal, by, negotiation, { about = null, manner = 'offer' } = {}, ruleRegistry = RuleRegistry_1.instance) {
        super(by, negotiation, ruleRegistry);
        this._settled = null;
        this._assertBetween(deal);
        this._about = about;
        this._deal = deal;
        this._manner = manner;
        this.addKey('about', 'deal', 'manner', 'settled');
    }
    // Loading a game runs no constructor, so each of these is missing from a proposal saved before it had them.
    about() {
        var _a;
        return (_a = this._about) !== null && _a !== void 0 ? _a : null;
    }
    /** The deal as it was put, with any open terms still open. */
    deal() {
        var _a;
        return (_a = this._deal) !== null && _a !== void 0 ? _a : null;
    }
    manner() {
        var _a;
        return (_a = this._manner) !== null && _a !== void 0 ? _a : 'offer';
    }
    /** The deal that was carried out when this was accepted, with every term said exactly. */
    settled() {
        var _a;
        return (_a = this._settled) !== null && _a !== void 0 ? _a : null;
    }
    /**
     * Makes the deal `accept` agrees to ready to be carried out (`core-deal`'s `settle`), before the answer is recorded.
     *  Answers `null`, or why it can't be. Once for each answer, however often it is asked, and for one answer only.
     */
    async settle(accept) {
        const outcome = await this._settle(accept);
        return outcome instanceof settle_1.DealFailure ? outcome : null;
    }
    /**
     * Accepting carries out what was settled for that answer, if it still can be. If it can't, the resolution is `Lapsed`
     *  and nothing else happens. An answer that wasn't settled is settled first, but by then whoever runs the meeting may
     *  have recorded it as accepted: `answer` settles, then records. A deal is answered once.
     */
    async resolve(resolution) {
        if (this.deal() === null) {
            return super.resolve(resolution);
        }
        this._assertUnanswered(resolution);
        if (!(resolution instanceof Accept_1.default)) {
            return super.resolve(resolution);
        }
        const outcome = await this._settle(resolution);
        this._assertUnanswered(resolution);
        if (outcome instanceof settle_1.DealFailure ||
            // Something may have changed since it was settled.
            (0, settle_1.checkDeal)(outcome, this.ruleRegistry(), this) !== null) {
            return super.resolve(new Lapsed_1.default(resolution.by(), this, this.ruleRegistry()));
        }
        this._resolution = resolution;
        this._settled = outcome;
        await Promise.all(this.ruleRegistry().process(BeforeCarriedOut_1.default, this));
        await (0, carryOut_1.carryOut)(outcome, this.ruleRegistry(), this);
        return super.resolve(resolution);
    }
    _assertUnanswered(resolution) {
        var _a;
        const answer = (_a = settling.get(this)) === null || _a === void 0 ? void 0 : _a.accept;
        if (this.resolved() ||
            // Only the fall through of the answer being settled may take its place.
            (answer !== undefined &&
                answer !== resolution &&
                !(resolution instanceof Lapsed_1.default))) {
            throw new TypeError('A deal is answered once.');
        }
    }
    _settle(accept) {
        var _a;
        this._assertUnanswered(accept);
        const under = settling.get(this), deal = (_a = accept.deal()) !== null && _a !== void 0 ? _a : this.deal();
        if (under !== undefined) {
            return under.outcome;
        }
        if (deal === null) {
            throw new TypeError('There is no deal to settle.');
        }
        this._assertBetween(deal);
        const outcome = (0, settle_1.settle)(deal, this.ruleRegistry(), this);
        settling.set(this, { accept, outcome });
        return outcome;
    }
    _assertBetween(deal) {
        if (deal !== null && !this.isBetween(...deal.players())) {
            throw new TypeError("The deal isn't between the negotiation's two players.");
        }
    }
}
exports.ProposeDeal = ProposeDeal;
exports.default = ProposeDeal;
//# sourceMappingURL=ProposeDeal.js.map