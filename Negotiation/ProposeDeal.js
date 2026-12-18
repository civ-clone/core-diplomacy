"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProposeDeal = void 0;
const settle_1 = require("@civ-clone/core-deal/settle");
const Proposal_1 = require("./Proposal");
const RuleRegistry_1 = require("@civ-clone/core-rule/RuleRegistry");
const Accept_1 = require("../Proposal/Accept");
const BeforeCarriedOut_1 = require("../Rules/Proposal/BeforeCarriedOut");
const Deal_1 = require("@civ-clone/core-deal/Deal");
const Lapsed_1 = require("../Proposal/Lapsed");
const carryOut_1 = require("@civ-clone/core-deal/carryOut");
// The Accept each proposal is being answered with, and the deal it is settled on once it is. Not saved: a meeting ends
//  in the turn it starts.
const claims = new WeakMap();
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
    /** The Accept it is being answered with, while that is settled and carried out: for a rule that asks a player to pick. */
    answering() {
        var _a, _b;
        return (_b = (_a = claims.get(this)) === null || _a === void 0 ? void 0 : _a.accept) !== null && _b !== void 0 ? _b : null;
    }
    /**
     * Throws if `resolution` can't be its answer: it is another proposal's, or its own player's, or this is answered or
     *  being answered already. Call it before recording an answer. Any answer will do where there is no deal.
     */
    assertAnswer(resolution) {
        if (this.deal() === null) {
            return;
        }
        if (resolution.proposal() !== this ||
            !resolution.for().includes(this.by())) {
            throw new TypeError('A deal is answered by the player it was put to.');
        }
        const accept = this.answering();
        if (this.resolved() ||
            // Only its falling through takes the place of the answer it is being settled for.
            (accept !== null &&
                accept !== resolution &&
                !(resolution instanceof Lapsed_1.default))) {
            throw new TypeError('A deal is answered once.');
        }
    }
    /** Whether `accept` has been settled, and its deal could still be carried out now. */
    isReady(accept) {
        const claim = claims.get(this);
        return (claim !== undefined &&
            claim.accept === accept &&
            claim.settled !== null &&
            (0, settle_1.checkDeal)(claim.settled, this.ruleRegistry(), this) === null);
    }
    /**
     * Makes the deal `accept` agrees to ready to be carried out (`core-deal`'s `settle`), before the answer is recorded.
     *  Answers `null`, or why it can't be. Once for each answer, however often it is asked, and for one answer only. If it
     *  throws, as where a player's client has gone, nothing has been answered and it can be again.
     */
    async settle(accept) {
        this.assertAnswer(accept);
        const claim = claims.get(this), outcome = await (claim ? claim.outcome : this._claim(accept));
        return outcome instanceof settle_1.DealFailure ? outcome : null;
    }
    /**
     * Accepting carries out what was settled for that answer, if it still can be. If it can't, the resolution is `Lapsed`
     *  and nothing is given. An answer that wasn't settled is settled first, but by then whoever runs the meeting may have
     *  recorded it as accepted: `answer` settles, then records. A deal is answered once.
     */
    async resolve(resolution) {
        this.assertAnswer(resolution);
        if (this.deal() === null || !(resolution instanceof Accept_1.default)) {
            return super.resolve(resolution);
        }
        // Nothing is waited for between checking a settled deal and giving its first term, unless a rule asks for it, and
        //  then it is checked again: two meetings could otherwise spend the same gold.
        if (!this.isReady(resolution)) {
            await this.settle(resolution);
            this.assertAnswer(resolution);
            if (!this.isReady(resolution)) {
                return this._lapse(resolution);
            }
        }
        this._resolution = resolution;
        const before = this.ruleRegistry().process(BeforeCarriedOut_1.default, this);
        if (before.length > 0) {
            await Promise.all(before);
            if (!this.isReady(resolution)) {
                return this._lapse(resolution);
            }
        }
        this._settled = claims.get(this).settled;
        await (0, carryOut_1.carryOut)(this._settled, this.ruleRegistry(), this);
        return super.resolve(resolution);
    }
    _claim(accept) {
        var _a;
        const deal = (_a = accept.deal()) !== null && _a !== void 0 ? _a : this.deal();
        if (deal === null) {
            throw new TypeError('There is no deal to settle.');
        }
        this._assertBetween(deal);
        const claim = {
            accept,
            // Not before the claim is made, as the rules it asks could answer too.
            outcome: Promise.resolve()
                .then(() => (0, settle_1.settle)(deal, this.ruleRegistry(), this))
                .then((outcome) => {
                if (outcome instanceof Deal_1.default) {
                    claim.settled = outcome;
                }
                return outcome;
            }, (error) => {
                claims.delete(this);
                throw error;
            }),
            settled: null,
        };
        claims.set(this, claim);
        return claim.outcome;
    }
    _lapse(accept) {
        return super.resolve(new Lapsed_1.default(accept.by(), this, this.ruleRegistry()));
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