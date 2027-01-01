import {
  EntityRegistry,
  IEntityRegistry,
} from '@civ-clone/core-registry/EntityRegistry';
import { IDeclaration } from './Declaration';
import { IInteraction } from './Interaction';
import Player from '@civ-clone/core-player/Player';
export interface IInteractionRegistry extends IEntityRegistry<IInteraction> {
  getByPlayer(player: Player): IInteraction[];
  getByPlayers(...players: Player[]): IInteraction[];
  getDeclarationsByPlayers(...players: Player[]): IDeclaration[];
}
export declare class InteractionRegistry
  extends EntityRegistry<IInteraction>
  implements IInteractionRegistry
{
  private _byPlayers;
  private _declarationsByPlayers;
  constructor();
  getByPlayer(player: Player): IInteraction[];
  getByPlayers(...players: Player[]): IInteraction[];
  /** The declarations between exactly `players`, in the order they were made: `getByPlayers` without the talks. */
  getDeclarationsByPlayers(...players: Player[]): IDeclaration[];
}
export declare const instance: InteractionRegistry;
export default InteractionRegistry;
