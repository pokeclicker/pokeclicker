import * as GameConstants from '../GameConstants';
import AchievementRequirement from './AchievementRequirement';

export default class AlphaSizeRequirement extends AchievementRequirement {
    constructor(pokemonRequired: number, public sizeRequired: number, private pokemonIds?: ReadonlySet<number>) {
        super(pokemonRequired, GameConstants.AchievementOption.more, GameConstants.AchievementType['Alpha Pokemon']);
    }

    public getProgress(): number {
        return App.game.party.caughtPokemon.filter(pokemon =>
            (!this.pokemonIds || this.pokemonIds.has(pokemon.id)) && pokemon.alphaSize >= this.sizeRequired
        ).length;
    }

    public hint(): string {
        if (this.pokemonIds) {
            return `Record an Alpha of any size for ${this.requiredValue} distinct Pokémon in the Hisui roster.`;
        }
        return `Record an Alpha size of at least ${this.sizeRequired}% for ${this.requiredValue} Pokémon.`;
    }

    public toString(): string {
        return `${super.toString()} ${this.sizeRequired}${this.pokemonIds ? ' Hisui' : ''}`;
    }
}
