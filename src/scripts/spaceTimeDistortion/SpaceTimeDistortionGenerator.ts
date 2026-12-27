/// <reference path="../../declarations/utilities/SeededRand.d.ts" />
/// <reference path="SpaceTimeDistortionData.ts" />

interface GeneratedDistortion {
    route: number;
    enemies: DetailedPokemon[];
    bosses: PokemonNameType[];
}


class DistortionRand extends SeededRand {}

class SpaceTimeDistortionGenerator {

    private static rngOffset = 100000;

    public static getPossibleEnemies(): Set<PokemonNameType> {
        const enemies = new Set<PokemonNameType>();
        distortionAreas.forEach(area => {
            area.common.forEach(name => enemies.add(name));
            area.outbreaks.forEach(family => family.pokemon.forEach(name => enemies.add(name)));
            this.getRoutes(area).forEach(route => this.getNativePokemon(route).forEach(name => enemies.add(name)));
        });
        return enemies;
    }

    public static getPossibleBosses(): Set<PokemonNameType> {
        return new Set(distortionAreas.flatMap(area => [
            ...area.rare,
            ...area.outbreaks.flatMap(family => family.bosses ?? []),
        ]));
    }

    private static getRoutes(area: DistortionArea): number[] {
        return Array.from(GameConstants.Environments[area.environment][GameConstants.Region.hisui])
            .filter((location): location is number => typeof location === 'number');
    }

    private static getNativePokemon(route: number): PokemonNameType[] {
        const { land, water, headbutt } = Routes.getRoute(GameConstants.Region.hisui, route).pokemon;
        return [...new Set([...land, ...water, ...headbutt])];
    }

    /**
     * Draw consecutive groups from a seeded shuffle.
     * Once every entry has been selected, start a new shuffle.
     * Wrap around if the final group would otherwise be incomplete.
     */
    private static draw<T>(pool: T[], count: number, index: number, seed: number): T[] {
        const groups = Math.ceil(pool.length / count);
        const cycle = Math.floor(index / groups);
        const start = index % groups * count;
        DistortionRand.seed(seed + cycle);
        const shuffled = DistortionRand.shuffleArray(pool);
        return shuffled.concat(shuffled).slice(start, start + count);
    }

    private static weightedPokemon(pokemon: PokemonNameType[], weight: number): DetailedPokemon[] {
        return pokemon.map(name => ({ pokemon: name, options: { weight: weight / pokemon.length } }));
    }

    public static generate(trainerId: string, index: number): GeneratedDistortion {
        const seed = Number(trainerId) + 1;
        const [area] = this.draw(distortionAreas, 1, index, seed);
        const visit = Math.floor(index / distortionAreas.length);
        const routes = this.getRoutes(area);
        const areaSeed = seed + routes[0] * (SpaceTimeDistortionGenerator.rngOffset * 10);
        const [route] = this.draw(routes, 1, visit, areaSeed);
        const families = this.draw(area.outbreaks, 3, visit, areaSeed + SpaceTimeDistortionGenerator.rngOffset);
        const rare = this.draw(area.rare, 1, visit, areaSeed + (SpaceTimeDistortionGenerator.rngOffset * 3));

        const bosses = [...new Set([...rare, ...families.flatMap(family => family.bosses ?? [])])];
        const common = this.draw(area.common, 3, visit, areaSeed + (SpaceTimeDistortionGenerator.rngOffset * 2))
            .filter(name => !bosses.includes(name));
        const outbreaks = families.flatMap(family => family.pokemon)
            .filter(name => !common.includes(name) && !bosses.includes(name));

        const native = this.getNativePokemon(route)
            .filter(name => !common.includes(name) && !outbreaks.includes(name) && !bosses.includes(name));
        DistortionRand.seed(seed + index + (SpaceTimeDistortionGenerator.rngOffset * 1000));
        const enemies = [
            ...this.weightedPokemon(DistortionRand.shuffleArray(native).slice(0, 4), 20),
            ...this.weightedPokemon(outbreaks, 40),
            ...this.weightedPokemon(common, 40),
        ];
        return { route, enemies, bosses };
    }
}
