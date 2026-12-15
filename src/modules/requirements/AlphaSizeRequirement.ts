import * as GameConstants from '../GameConstants';
import AchievementRequirement from './AchievementRequirement';

export default class AlphaSizeRequirement extends AchievementRequirement {
    constructor(pokemonRequired: number, public sizeRequired: number) {
        super(pokemonRequired, GameConstants.AchievementOption.more, GameConstants.AchievementType['Alpha Pokemon']);
    }

    public getProgress(): number {
        return App.game.party.caughtPokemon.filter(pokemon => pokemon.alphaSize >= this.sizeRequired).length;
    }

    public hint(): string {
        return `Record an Alpha size of at least ${this.sizeRequired}% for ${this.requiredValue} Pokémon.`;
    }

    public toString(): string {
        return `${super.toString()} ${this.sizeRequired}`;
    }
}
