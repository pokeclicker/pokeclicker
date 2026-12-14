import * as GameConstants from '../GameConstants';
import AchievementRequirement from './AchievementRequirement';

export default class AlphaSizeRequirement extends AchievementRequirement {
    // Hisui Pokédex and PokéClicker's Hisui encounters, with separately tracked forms.
    public static readonly hisuiPokemon = new Set([
        25, 26, 35, 36, 37, 37.01, 38, 38.01, 41, 42, 46, 47,
        54, 55, 58.01, 59.01, 59.02, 63, 64, 65, 66, 67, 68, 72,
        73, 74, 75, 76, 77, 78, 81, 82, 92, 93, 94, 95,
        100.01, 101.01, 101.02, 108, 111, 112, 113, 114, 122, 123, 125, 126,
        129, 130, 133, 134, 135, 136, 137, 143, 155, 156, 157.01, 169,
        172, 173, 175, 176, 185, 190, 193, 196, 197, 198, 200, 201,
        201.01, 201.02, 201.03, 201.04, 201.05, 201.06, 201.07, 201.08, 201.09, 201.10, 201.11, 201.12,
        201.13, 201.14, 201.15, 201.16, 201.17, 201.18, 201.19, 201.20, 201.21, 201.22, 201.23, 201.24,
        201.25, 201.26, 201.27, 207, 208, 211.01, 212, 214, 215, 215.01, 216, 217,
        220, 221, 223, 224, 226, 233, 234, 239, 240, 242, 265, 266,
        267, 268, 269, 280, 281, 282, 299, 315, 339, 340, 355, 356,
        358, 361, 362, 363, 364, 365, 387, 388, 389, 390, 391, 392,
        393, 394, 395, 396, 397, 398, 399, 400, 401, 402, 403, 404,
        405, 406, 407, 408, 409, 410, 411, 412, 412.01, 412.02, 413, 413.01,
        413.02, 414, 415, 416, 417, 418, 419, 420, 421, 421.01, 422, 422.01,
        423, 423.01, 424, 425, 426, 427, 428, 429, 430, 431, 432, 433,
        434, 435, 436, 437, 438, 439, 440, 441, 442, 442.01, 443, 444,
        445, 446, 447, 448, 449, 450, 451, 452, 453, 454, 455, 456,
        457, 458, 459, 460, 461, 462, 463, 464, 465, 466, 467, 468,
        469, 470, 471, 472, 473, 474, 475, 476, 477, 478, 479, 479.01,
        479.02, 479.03, 479.04, 479.05, 479.06, 480, 481, 482, 483.01, 484.01,
        485, 486, 487.01, 488, 489, 490, 491, 492, 492.01, 493, 493.01,
        493.02, 493.03, 493.04, 493.05, 493.06, 493.07, 493.08, 493.09, 493.10, 493.11, 493.12, 493.13,
        493.14, 493.15, 493.16, 493.17, 501, 502, 503.01, 548, 549.01, 549.02, 550.02, 570.01,
        571.01, 627, 628.01, 641, 641.01, 642, 642.01, 645, 645.01, 700, 704, 705.01,
        706.01, 712, 713.01, 713.02, 722, 723, 724.01, 899, 900, 900.01, 901, 902,
        902.01, 903, 904, 905, 905.01,
    ]);

    constructor(pokemonRequired: number, public sizeRequired: number, private pokemonIds?: ReadonlySet<number>) {
        super(pokemonRequired, GameConstants.AchievementOption.more, GameConstants.AchievementType['Alpha Pokemon']);
    }

    public getProgress(): number {
        const statistics = App.game.statistics;
        // The capture counter also tracks newly added records in the stats proxy.
        if (!statistics.totalAlphaPokemonCaptured()) {
            return 0;
        }
        return Object.keys(statistics.alphaPokemonSize).filter(id =>
            (!this.pokemonIds || this.pokemonIds.has(Number(id))) && statistics.alphaPokemonSize[id]() >= this.sizeRequired
        ).length;
    }

    public hint(): string {
        if (this.pokemonIds === AlphaSizeRequirement.hisuiPokemon) {
            return `Record an Alpha of any size for ${this.requiredValue} distinct Pokémon in the Hisui roster.`;
        }
        return `Record an Alpha size of at least ${this.sizeRequired}% for ${this.requiredValue} Pokémon.`;
    }

    public toString(): string {
        return `${super.toString()} ${this.sizeRequired}${this.pokemonIds ? ' Hisui' : ''}`;
    }
}
