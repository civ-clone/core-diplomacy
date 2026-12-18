"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.answer = void 0;
const RuleRegistry_1 = require("@civ-clone/core-rule/RuleRegistry");
const Accept_1 = require("../Proposal/Accept");
const Lapsed_1 = require("../Proposal/Lapsed");
const ProposeDeal_1 = require("./ProposeDeal");
/**
 * Answers a proposal in its meeting: the answer is recorded (`Negotiation#proceed`), then what it does is done
 *  (`Proposal#resolve`). A deal is settled before its Accept is recorded, so one that can't be carried out is recorded
 *  as `Lapsed`, never as accepted. Answers the resolution recorded.
 *
 * Whoever runs a meeting should answer with this, rather than calling the two. A deal that lapses after its Accept is
 *  recorded would count as accepted to anything that reads the meeting's answers, such as a rule for when two players may
 *  next meet.
 */
const answer = async (resolution, ruleRegistry = RuleRegistry_1.instance) => {
    const proposal = resolution.proposal(), recorded = resolution instanceof Accept_1.default &&
        proposal instanceof ProposeDeal_1.default &&
        proposal.deal() !== null &&
        (await proposal.settle(resolution)) !== null
        ? new Lapsed_1.default(resolution.by(), proposal, ruleRegistry)
        : resolution;
    proposal.negotiation().proceed(recorded);
    await proposal.resolve(recorded);
    return recorded;
};
exports.answer = answer;
exports.default = exports.answer;
//# sourceMappingURL=answer.js.map