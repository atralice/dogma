function resolveSubject(map, input) {
    if (input.startsWith('feature:') || input.startsWith('surface:') || input.startsWith('zone:')) {
        const [type, id] = input.split(':', 2);
        if (type === 'feature' && map.features.some(f => f.data.id === id)) {
            return input;
        }
        if (type === 'surface' && map.surfaces.some(s => s.data.id === id)) {
            return input;
        }
        if (type === 'zone' && map.zones.some(z => z.data.id === id)) {
            return input;
        }
        return null;
    }
    if (map.features.some(f => f.data.id === input)) {
        return `feature:${input}`;
    }
    if (map.surfaces.some(s => s.data.id === input)) {
        return `surface:${input}`;
    }
    if (map.zones.some(z => z.data.id === input)) {
        return `zone:${input}`;
    }
    return null;
}
function getMetadata(map, subject) {
    const [type, id] = subject.split(':', 2);
    switch (type) {
        case 'feature': {
            const feature = map.features.find(f => f.data.id === id);
            if (feature) {
                return {
                    title: feature.data.title,
                    what: feature.data.what,
                    status: feature.data.status,
                };
            }
            break;
        }
        case 'surface': {
            const surface = map.surfaces.find(s => s.data.id === id);
            if (surface) {
                return {
                    title: surface.data.title,
                    what: surface.data.what,
                    status: surface.data.status,
                };
            }
            break;
        }
        case 'zone': {
            const zone = map.zones.find(z => z.data.id === id);
            if (zone) {
                return {
                    title: zone.data.title,
                    what: undefined,
                };
            }
            break;
        }
    }
    return undefined;
}
export function whoowns(map, subject) {
    const fatalErrors = map.errors.filter(e => e.fatal);
    if (fatalErrors.length > 0) {
        throw new Error(`Failed to load data: ${fatalErrors.map(e => `${e.file}: ${e.error}`).join(', ')}`);
    }
    if (!subject) {
        const criticalSubjects = map.criticality
            .filter(c => c.level === 'critical')
            .map(c => c.subject);
        const subjects = criticalSubjects.length > 0
            ? criticalSubjects
            : map.ownership.map(o => o.subject);
        return subjects.map(s => {
            const ownership = map.ownership.find(o => o.subject === s);
            const criticality = map.criticality.find(c => c.subject === s);
            const metadata = getMetadata(map, s);
            return {
                subject: s,
                ownership: ownership ? {
                    owners: ownership.owners,
                    backup: ownership.backup,
                } : undefined,
                criticality: criticality ? {
                    level: criticality.level,
                } : null,
                metadata,
            };
        });
    }
    const resolvedSubject = resolveSubject(map, subject);
    if (!resolvedSubject) {
        throw new Error(`Subject not found: ${subject}`);
    }
    const ownership = map.ownership.find(o => o.subject === resolvedSubject);
    const criticality = map.criticality.find(c => c.subject === resolvedSubject);
    const metadata = getMetadata(map, resolvedSubject);
    return {
        subject: resolvedSubject,
        ownership: ownership ? {
            owners: ownership.owners,
            backup: ownership.backup,
        } : undefined,
        criticality: criticality ? {
            level: criticality.level,
        } : null,
        metadata,
    };
}
