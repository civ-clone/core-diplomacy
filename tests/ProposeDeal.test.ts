import Accept from '../Proposal/Accept';
import Accepted from '../Rules/Proposal/Accepted';
import BeforeCarriedOut from '../Rules/Proposal/BeforeCarriedOut';
import Criterion from '@civ-clone/core-rule/Criterion';
import Deal from '@civ-clone/core-deal/Deal';
import Decline from '../Proposal/Decline';
import Declined from '../Rules/Proposal/Declined';
import Effect from '@civ-clone/core-rule/Effect';
import InteractionRule from '../Rules/Negotiation/Interaction';
import Lapsed from '../Proposal/Lapsed';
import Negotiation from '../Negotiation';
import OpenTerm from '@civ-clone/core-deal/OpenTerm';
import Player from '@civ-clone/core-player/Player';
import ProposeDeal from '../Negotiation/ProposeDeal';
import Resolved from '../Rules/Proposal/Resolved';
import RuleRegistry from '@civ-clone/core-rule/RuleRegistry';
import Term from '@civ-clone/core-deal/Term';
import TermCarriedOut from '@civ-clone/core-deal/Rules/TermCarriedOut';
import TermChoices from '@civ-clone/core-deal/Rules/TermChoices';
import TermInRules from '@civ-clone/core-deal/Rules/TermInRules';
import TermPicked from '@civ-clone/core-deal/Rules/TermPicked';
import TermValid from '@civ-clone/core-deal/Rules/TermValid';
import Terminate from '../Negotiation/Terminate';
import { answer } from '../Negotiation/answer';
import { expect } from 'chai';

class FavourTerm extends Term {
  readonly name: string;

  constructor(from: Player, to: Player, name: string) {
    super(from, to);

    this.name = name;
  }

  isSameAs(other: Term): boolean {
    return other instanceof FavourTerm && other.name === this.name;
  }
}

// What a promise rejects with, or null.
const failure = (given: Promise<unknown>): Promise<unknown> =>
  given.then(
    () => null,
    (error) => error
  );

// Two players in a meeting, in a game with favours to give, which writes down everything that happens in `log`. Nobody
//  can give a favour called 'lost'.
const meeting = () => {
  const ruleRegistry = new RuleRegistry(),
    log: string[] = [],
    // Waits first, so anything that doesn't wait for it runs before it.
    note = (text: string) =>
      new Effect(async () => {
        await new Promise((resolve) => setImmediate(resolve));

        log.push(text);
      }),
    by = new Player(ruleRegistry),
    other = new Player(ruleRegistry),
    negotiation = new Negotiation(by, other, ruleRegistry),
    favour = (name: string) => new FavourTerm(other, by, name),
    propose = (deal: Deal | null) =>
      new ProposeDeal(deal, by, negotiation, {}, ruleRegistry);

  ruleRegistry.register(
    new TermInRules(new Effect((): boolean => true)),
    new TermValid(
      new Effect((term: Term): boolean => (term as FavourTerm).name !== 'lost')
    ),
    new TermChoices(
      new Effect((): Term[] => [
        favour('lost'),
        favour('left'),
        favour('right'),
      ])
    ),
    new TermPicked(
      new Effect(
        async (term: OpenTerm, choices: Term[]): Promise<Term> => choices[0]
      )
    ),
    new TermCarriedOut(
      new Effect(async (term: Term) => void log.push((term as FavourTerm).name))
    ),
    new InteractionRule(
      new Effect((step) => void log.push(step.constructor.name))
    ),
    new BeforeCarriedOut(note('before')),
    new Resolved(
      new Criterion((resolution) => resolution instanceof Accept),
      note('resolved')
    ),
    new Resolved(
      new Criterion((resolution) => !(resolution instanceof Accept)),
      note('resolved, not accepted')
    ),
    new Accepted(note('accepted')),
    new Declined(note('declined'))
  );

  return {
    accept: (proposal: ProposeDeal, deal?: Deal) =>
      new Accept(other, proposal, ruleRegistry, deal),
    by,
    favour,
    log,
    negotiation,
    other,
    propose,
    ruleRegistry,
  };
};

describe('ProposeDeal', (): void => {
  it('is settled, recorded and carried out, and only then are the rules for answers heard', async (): Promise<void> => {
    const {
        accept,
        by,
        favour,
        log,
        negotiation,
        other,
        propose,
        ruleRegistry,
      } = meeting(),
      proposal = propose(
        new Deal(
          by,
          other,
          favour('seat'),
          new OpenTerm(other, by, [FavourTerm], by)
        )
      ),
      given = accept(proposal);

    expect(await answer(given, ruleRegistry)).equal(given);
    expect(log).eql([
      'Accept',
      'before',
      'seat',
      'left',
      'resolved',
      'accepted',
    ]);
    expect(negotiation.lastInteraction()).equal(given);
    expect(proposal.resolution()).equal(given);
    // What was put stays as it was put.
    expect(proposal.deal()!.isOpen()).true;
    expect(proposal.settled()!.isOpen()).false;
  });

  it('is recorded as lapsed when it can’t be carried out, and no rule for answers hears', async (): Promise<void> => {
    const {
        accept,
        by,
        favour,
        log,
        negotiation,
        other,
        propose,
        ruleRegistry,
      } = meeting(),
      proposal = propose(new Deal(by, other, favour('seat'), favour('lost'))),
      recorded = await answer(accept(proposal), ruleRegistry);

    expect(recorded).instanceof(Lapsed);
    expect(recorded).not.instanceof(Accept);
    expect(recorded).not.instanceof(Decline);
    expect(recorded.by()).equal(other);
    expect(negotiation.interactions()).eql([recorded]);
    expect(proposal.resolution()).equal(recorded);
    expect(proposal.settled()).null;
    expect(log).eql(['Lapsed']);
  });

  it('does nothing when it is declined but say so', async (): Promise<void> => {
    const { by, favour, log, other, propose, ruleRegistry } = meeting(),
      proposal = propose(new Deal(by, other, favour('seat')));

    await answer(new Decline(other, proposal, ruleRegistry), ruleRegistry);

    expect(log).eql(['Decline', 'resolved, not accepted', 'declined']);
    expect(proposal.settled()).null;
  });

  it('settles itself when it is resolved without being settled', async (): Promise<void> => {
    const { accept, by, favour, log, other, propose } = meeting(),
      good = propose(new Deal(by, other, favour('seat'))),
      bad = propose(new Deal(by, other, favour('lost')));

    await good.resolve(accept(good));
    expect(log.splice(0)).eql(['before', 'seat', 'resolved', 'accepted']);

    await bad.resolve(accept(bad));
    expect(log).eql([]);
    expect(bad.resolution()).instanceof(Lapsed);
  });

  it('carries out what the other player settles on instead, and leaves what was asked', async (): Promise<void> => {
    const { accept, by, favour, log, other, propose, ruleRegistry } = meeting(),
      proposal = propose(new Deal(by, other, favour('seat')));

    await answer(
      accept(proposal, new Deal(by, other, favour('wave'))),
      ruleRegistry
    );

    expect(log).eql(['Accept', 'before', 'wave', 'resolved', 'accepted']);
    expect((proposal.deal()!.terms()[0] as FavourTerm).name).equal('seat');
    expect((proposal.settled()!.terms()[0] as FavourTerm).name).equal('wave');
  });

  it('lapses when what they settle on instead can’t be, rather than carrying out what was asked', async (): Promise<void> => {
    const { accept, by, favour, log, other, propose, ruleRegistry } = meeting(),
      proposal = propose(new Deal(by, other, favour('seat')));

    expect(
      await answer(
        accept(proposal, new Deal(by, other, favour('lost'))),
        ruleRegistry
      )
    ).instanceof(Lapsed);
    expect(log).eql(['Lapsed']);
  });

  it('lapses if it can’t be carried out any more once it has been settled', async (): Promise<void> => {
    const { accept, by, favour, log, other, propose, ruleRegistry } = meeting(),
      proposal = propose(new Deal(by, other, favour('seat'))),
      given = accept(proposal);

    expect(await proposal.settle(given)).null;

    ruleRegistry.register(new TermValid(new Effect((): boolean => false)));

    await proposal.resolve(given);

    expect(log).eql([]);
    expect(proposal.resolution()).instanceof(Lapsed);
    expect(proposal.settled()).null;
  });

  it('is answered once, in turn or at the same time', async (): Promise<void> => {
    const {
        accept,
        by,
        favour,
        log,
        negotiation,
        other,
        propose,
        ruleRegistry,
      } = meeting(),
      proposal = propose(new Deal(by, other, favour('seat'))),
      [first, second] = await Promise.all([
        failure(answer(accept(proposal), ruleRegistry)),
        failure(answer(accept(proposal), ruleRegistry)),
      ]);

    expect(first).null;
    expect(second).instanceof(TypeError);
    expect(await failure(answer(accept(proposal), ruleRegistry))).instanceof(
      TypeError
    );
    expect(
      await failure(
        proposal.resolve(new Decline(other, proposal, ruleRegistry))
      )
    ).instanceof(TypeError);
    expect(log).eql(['Accept', 'before', 'seat', 'resolved', 'accepted']);
    expect(negotiation.interactions()).length(1);
  });

  it('is answered once however it was answered, with nothing more recorded', async (): Promise<void> => {
    const {
        accept,
        by,
        favour,
        log,
        negotiation,
        other,
        propose,
        ruleRegistry,
      } = meeting(),
      decline = (proposal: ProposeDeal) =>
        new Decline(other, proposal, ruleRegistry),
      declined = propose(new Deal(by, other, favour('seat'))),
      twice = propose(new Deal(by, other, favour('wave'))),
      given = accept(twice);

    await answer(decline(declined), ruleRegistry);
    expect(await failure(answer(accept(declined), ruleRegistry))).instanceof(
      TypeError
    );
    expect(negotiation.interactions()).length(1);
    log.splice(0);

    const results = await Promise.all([
      failure(twice.resolve(given)),
      failure(twice.resolve(given)),
    ]);

    expect(results.filter((result) => result !== null)).length(1);
    expect(log.filter((entry) => entry === 'wave')).length(1);
  });

  it('can’t be refused while someone is picking, or by a rule as it is settled', async (): Promise<void> => {
    const { accept, by, log, negotiation, other, propose, ruleRegistry } =
        meeting(),
      proposal = propose(
        new Deal(by, other, new OpenTerm(other, by, [FavourTerm], by))
      ),
      failures: unknown[] = [];

    ruleRegistry.register(
      new TermPicked(
        new Effect(async (term: OpenTerm, choices: Term[]): Promise<Term> => {
          for (const other of [
            new Decline(proposal.players()[1], proposal, ruleRegistry),
            accept(proposal),
          ]) {
            failures.push(await failure(answer(other, ruleRegistry)));
          }

          return choices[0];
        })
      )
    );

    await answer(accept(proposal), ruleRegistry);

    expect(failures).length(2);
    failures.forEach((error) => expect(error).instanceof(TypeError));
    expect(negotiation.interactions()).length(1);
    expect(log).eql(['Accept', 'before', 'left', 'resolved', 'accepted']);
  });

  it('can be answered again when whoever was to pick couldn’t be asked', async (): Promise<void> => {
    const { accept, by, log, negotiation, other, propose, ruleRegistry } =
        meeting(),
      proposal = propose(
        new Deal(by, other, new OpenTerm(other, by, [FavourTerm], by))
      ),
      gone = new TermPicked(
        new Effect(async (): Promise<Term> => {
          throw new Error('The client has gone.');
        })
      );

    ruleRegistry.register(gone);

    expect(
      ((await failure(answer(accept(proposal), ruleRegistry))) as Error).message
    ).equal('The client has gone.');
    expect(negotiation.interactions()).length(0);
    expect(proposal.answering()).null;

    ruleRegistry.unregister(gone);
    await answer(accept(proposal), ruleRegistry);

    expect(log).eql(['Accept', 'before', 'left', 'resolved', 'accepted']);
  });

  it('is answered by the player it was put to, with its own answer', async (): Promise<void> => {
    const { accept, by, favour, log, other, propose, ruleRegistry } = meeting(),
      deal = () => new Deal(by, other, favour('seat')),
      [one, two] = [propose(deal()), propose(deal())];

    expect(
      await failure(answer(new Accept(by, one, ruleRegistry), ruleRegistry))
    ).instanceof(TypeError);
    expect(
      await failure(
        answer(
          new Accept(new Player(ruleRegistry), one, ruleRegistry),
          ruleRegistry
        )
      )
    ).instanceof(TypeError);
    expect(await failure(two.resolve(accept(one)))).instanceof(TypeError);
    expect(log).eql([]);
  });

  it('never gives what another deal has just used up', async (): Promise<void> => {
    const { accept, by, favour, log, other, propose, ruleRegistry } = meeting(),
      deals = [1, 2].map(() => propose(new Deal(by, other, favour('seat'))));

    // One seat between the two.
    ruleRegistry.register(
      new TermValid(new Effect((): boolean => !log.includes('seat')))
    );

    const answers = await Promise.all(
      deals.map((proposal) => answer(accept(proposal), ruleRegistry))
    );

    expect(log.filter((entry) => entry === 'seat')).length(1);
    expect(answers.map((given) => given instanceof Lapsed)).eql([false, true]);
    expect(deals.map((proposal) => proposal.resolution())).eql(answers);
  });

  it('isn’t recorded as accepted if it can’t be carried out any more', async (): Promise<void> => {
    const {
        accept,
        by,
        favour,
        log,
        negotiation,
        other,
        propose,
        ruleRegistry,
      } = meeting(),
      proposal = propose(new Deal(by, other, favour('seat'))),
      given = accept(proposal);

    expect(await proposal.settle(given)).null;

    ruleRegistry.register(new TermValid(new Effect((): boolean => false)));

    expect(await answer(given, ruleRegistry)).instanceof(Lapsed);
    expect(negotiation.interactions()).length(1);
    expect(negotiation.interactions()[0]).instanceof(Lapsed);
    expect(log).eql(['Lapsed']);
  });

  it('lapses if what comes before it uses up what it gives', async (): Promise<void> => {
    const { accept, by, favour, log, other, propose, ruleRegistry } = meeting(),
      proposal = propose(new Deal(by, other, favour('seat')));

    ruleRegistry.register(
      new TermValid(new Effect((): boolean => !log.includes('before')))
    );

    expect(await answer(accept(proposal), ruleRegistry)).instanceof(Lapsed);
    expect(log).eql(['Accept', 'before']);
    expect(proposal.settled()).null;
  });

  it('has one answer, even when a rule gives another as the first is recorded', async (): Promise<void> => {
    for (const second of [Accept, Decline]) {
      const { by, favour, log, negotiation, other, propose, ruleRegistry } =
          meeting(),
        proposal = propose(new Deal(by, other, favour('seat'))),
        failures: Promise<unknown>[] = [];

      ruleRegistry.register(
        new InteractionRule(
          new Effect((): void => {
            failures.push(
              failure(
                answer(new second(other, proposal, ruleRegistry), ruleRegistry)
              )
            );
          })
        )
      );

      await answer(new Decline(other, proposal, ruleRegistry), ruleRegistry);

      expect(await Promise.all(failures)).length(1);
      expect(await failures[0]).instanceof(TypeError);
      expect(negotiation.interactions()).length(1);
      expect(log).eql(['Decline', 'resolved, not accepted', 'declined']);
    }
  });

  it('is recorded once when a rule gives the same answer as it is recorded', async (): Promise<void> => {
    const {
        accept,
        by,
        favour,
        log,
        negotiation,
        other,
        propose,
        ruleRegistry,
      } = meeting(),
      proposal = propose(new Deal(by, other, favour('seat'))),
      given = accept(proposal);

    let again: Promise<unknown> | null = null;

    ruleRegistry.register(
      new InteractionRule(
        new Effect((): void => {
          again ??= failure(answer(given, ruleRegistry));
        })
      )
    );

    await answer(given, ruleRegistry);

    expect(await again).instanceof(TypeError);
    expect(negotiation.interactions()).length(1);
    expect(log.filter((entry) => entry === 'seat')).length(1);
  });

  it('can be answered again if a rule throws before the answer is recorded', async (): Promise<void> => {
    const {
        accept,
        by,
        favour,
        log,
        negotiation,
        other,
        propose,
        ruleRegistry,
      } = meeting(),
      proposal = propose(new Deal(by, other, favour('seat'))),
      given = accept(proposal),
      broken = new TermValid(
        new Effect((): boolean => {
          throw new Error('Broken.');
        })
      );

    expect(await proposal.settle(given)).null;
    ruleRegistry.register(broken);

    expect(
      ((await failure(answer(given, ruleRegistry))) as Error).message
    ).equal('Broken.');
    expect(negotiation.interactions()).length(0);

    ruleRegistry.unregister(broken);
    await answer(accept(proposal), ruleRegistry);

    expect(log).eql(['Accept', 'before', 'seat', 'resolved', 'accepted']);
  });

  it('has lapsed if a rule throws once it is recorded and before anything is given', async (): Promise<void> => {
    const broken = new Effect((): never => {
      throw new Error('Broken.');
    });

    for (const rule of [
      () => new InteractionRule(broken),
      () => new BeforeCarriedOut(broken),
      () =>
        new BeforeCarriedOut(
          new Effect(async (): Promise<void> => {
            throw new Error('Broken.');
          })
        ),
    ]) {
      const {
          accept,
          by,
          favour,
          log,
          negotiation,
          other,
          propose,
          ruleRegistry,
        } = meeting(),
        proposal = propose(new Deal(by, other, favour('seat')));

      ruleRegistry.register(rule());

      expect(
        ((await failure(answer(accept(proposal), ruleRegistry))) as Error)
          .message
      ).equal('Broken.');
      expect(proposal.resolution()).instanceof(Lapsed);
      expect(proposal.settled()).null;
      expect(await failure(answer(accept(proposal), ruleRegistry))).instanceof(
        TypeError
      );
      expect(negotiation.interactions()).length(1);
      expect(log).not.include('seat');
    }
  });

  it('isn’t answered once the meeting is over, and nobody is asked to pick', async (): Promise<void> => {
    const { accept, by, log, negotiation, other, propose, ruleRegistry } =
        meeting(),
      proposal = propose(
        new Deal(by, other, new OpenTerm(other, by, [FavourTerm], by))
      );

    ruleRegistry.register(
      new TermPicked(
        new Effect((term: OpenTerm, choices: Term[]): Term => {
          log.push('asked');

          return choices[0];
        })
      )
    );
    negotiation.proceed(new Terminate(by, negotiation, ruleRegistry));

    for (const given of [
      answer(accept(proposal), ruleRegistry),
      proposal.resolve(accept(proposal)),
    ]) {
      expect(await failure(given)).instanceof(TypeError);
    }

    expect(log).eql(['Terminate']);
  });

  it('can’t be made to lapse by anyone', async (): Promise<void> => {
    const { by, favour, log, other, propose, ruleRegistry } = meeting(),
      proposal = propose(new Deal(by, other, favour('seat')));

    expect(
      await failure(
        answer(new Lapsed(other, proposal, ruleRegistry), ruleRegistry)
      )
    ).instanceof(TypeError);
    expect(proposal.resolved()).false;
    expect(log).eql([]);
  });

  it('never has the player who put it give what they didn’t put down', async (): Promise<void> => {
    const { accept, by, favour, log, other, propose, ruleRegistry } = meeting(),
      fromBy = (name: string) => new FavourTerm(by, other, name),
      proposal = () =>
        propose(new Deal(by, other, fromBy('map'), favour('seat')));

    expect(
      await failure(
        answer(
          accept(
            proposal(),
            new Deal(by, other, fromBy('crown'), favour('seat'))
          ),
          ruleRegistry
        )
      )
    ).instanceof(TypeError);
    expect(log).eql([]);

    await answer(
      accept(proposal(), new Deal(by, other, fromBy('map'), favour('wave'))),
      ruleRegistry
    );

    expect(log).include.members(['map', 'wave']);
  });

  it('asks once for what is left open, however often it is settled', async (): Promise<void> => {
    const { accept, by, log, other, propose, ruleRegistry } = meeting(),
      proposal = propose(
        new Deal(by, other, new OpenTerm(other, by, [FavourTerm], by))
      ),
      given = accept(proposal);

    ruleRegistry.register(
      new TermPicked(
        new Effect((term: OpenTerm, choices: Term[], deal, putAs): Term => {
          log.push('asked');
          expect(putAs).equal(proposal);
          expect(proposal.answering()).equal(given);

          return choices[1];
        })
      )
    );

    await proposal.settle(given);
    await proposal.settle(given);
    await proposal.resolve(given);

    expect(log).eql(['asked', 'before', 'right', 'resolved', 'accepted']);
  });

  it('is like any other proposal with no deal, as one saved before there were deals is', async (): Promise<void> => {
    const { accept, by, favour, log, other, propose, ruleRegistry } = meeting(),
      proposal = propose(null);

    // A loaded one has none of the fields.
    ['_about', '_deal', '_manner', '_settled'].forEach(
      (field) => delete (proposal as any)[field]
    );

    expect(proposal.about()).null;
    expect(proposal.deal()).null;
    expect(proposal.manner()).equal('offer');
    expect(proposal.settled()).null;

    await answer(accept(proposal), ruleRegistry);

    expect(log).eql(['Accept', 'resolved', 'accepted']);

    expect(
      await failure(
        answer(
          accept(propose(null), new Deal(by, other, favour('seat'))),
          ruleRegistry
        )
      )
    ).instanceof(TypeError);
  });

  it('says how it is put, and what it is the price of', (): void => {
    const { by, negotiation, propose, ruleRegistry } = meeting(),
      peace = propose(null),
      price = new ProposeDeal(
        null,
        by,
        negotiation,
        { about: peace, manner: 'demand' },
        ruleRegistry
      );

    expect(peace.manner()).equal('offer');
    expect(peace.about()).null;
    expect(price.manner()).equal('demand');
    expect(price.about()).equal(peace);
  });

  it('takes only a deal between the meeting’s two players', async (): Promise<void> => {
    const { accept, by, favour, log, other, propose, ruleRegistry } = meeting(),
      deal = new Deal(by, new Player(ruleRegistry)),
      failed = await answer(
        accept(propose(new Deal(by, other, favour('seat'))), deal),
        ruleRegistry
      ).catch((error) => error);

    expect(() => propose(deal)).throw(TypeError);
    expect(failed).instanceof(TypeError);
    expect(log).eql([]);
  });
});
