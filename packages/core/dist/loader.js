import yaml from 'js-yaml';
export async function loadMap(fs, basePath = '') {
    const errors = [];
    const configPath = basePath ? `${basePath}/appmap.yaml` : 'appmap.yaml';
    let config = null;
    if (!(await fs.exists(configPath))) {
        errors.push({ file: '.map/appmap.yaml', error: 'file not found', fatal: true });
    }
    else {
        try {
            const content = await fs.readFile(configPath);
            if (content) {
                config = yaml.load(content);
            }
        }
        catch (error) {
            errors.push({
                file: '.map/appmap.yaml',
                error: error instanceof Error ? error.message : String(error),
                fatal: true
            });
        }
    }
    if (!config) {
        return {
            config: { schema_version: 0, name: '', github: null, modes: [] },
            surfaces: [],
            features: [],
            zones: [],
            decisions: [],
            ownership: [],
            criticality: [],
            errors
        };
    }
    const surfacesPath = basePath ? `${basePath}/surfaces` : 'surfaces';
    const featuresPath = basePath ? `${basePath}/features` : 'features';
    const zonesPath = basePath ? `${basePath}/zones` : 'zones';
    const decisionsPath = basePath ? `${basePath}/decisions` : 'decisions';
    const surfacesResult = await loadYamlDir(fs, surfacesPath, 'surfaces');
    const featuresResult = await loadYamlDir(fs, featuresPath, 'features');
    const zonesResult = await loadYamlDir(fs, zonesPath, 'zones');
    const decisionsResult = await loadYamlDir(fs, decisionsPath, 'decisions');
    errors.push(...surfacesResult.errors);
    errors.push(...featuresResult.errors);
    errors.push(...zonesResult.errors);
    errors.push(...decisionsResult.errors);
    const ownershipPath = basePath ? `${basePath}/ownership.yaml` : 'ownership.yaml';
    const criticalityPath = basePath ? `${basePath}/criticality.yaml` : 'criticality.yaml';
    const ownershipResult = await loadListFile(fs, ownershipPath, 'ownership.yaml');
    const criticalityResult = await loadListFile(fs, criticalityPath, 'criticality.yaml');
    errors.push(...ownershipResult.errors);
    errors.push(...criticalityResult.errors);
    return {
        config,
        surfaces: surfacesResult.items,
        features: featuresResult.items,
        zones: zonesResult.items,
        decisions: decisionsResult.items,
        ownership: ownershipResult.data,
        criticality: criticalityResult.data,
        errors
    };
}
async function loadYamlDir(fs, dir, subdir) {
    const items = [];
    const errors = [];
    if (!(await fs.exists(dir))) {
        return { items, errors };
    }
    const files = (await fs.readDir(dir)).filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
    for (const file of files) {
        const filePath = `${dir}/${file}`;
        const relPath = `${subdir}/${file}`;
        try {
            const content = await fs.readFile(filePath);
            if (!content) {
                errors.push({ file: relPath, error: 'empty or invalid YAML', fatal: true });
                continue;
            }
            const data = yaml.load(content);
            if (!data) {
                errors.push({ file: relPath, error: 'empty or invalid YAML', fatal: true });
                continue;
            }
            const expectedId = file.replace(/\.(yaml|yml)$/, '');
            if (data.id && data.id !== expectedId) {
                errors.push({
                    file: relPath,
                    error: `id "${data.id}" does not match filename "${expectedId}"`,
                    fatal: false
                });
            }
            items.push({ file: relPath, data });
        }
        catch (error) {
            errors.push({
                file: relPath,
                error: error instanceof Error ? error.message : String(error),
                fatal: true
            });
        }
    }
    return { items, errors };
}
async function loadListFile(fs, filePath, fileName) {
    const errors = [];
    if (!(await fs.exists(filePath))) {
        return { data: [], errors: [] };
    }
    try {
        const content = await fs.readFile(filePath);
        if (!content) {
            return { data: [], errors: [] };
        }
        const parsed = yaml.load(content);
        if (!parsed) {
            return { data: [], errors: [] };
        }
        if (!Array.isArray(parsed)) {
            errors.push({
                file: fileName,
                error: 'expected array, got ' + typeof parsed,
                fatal: false
            });
            return { data: [], errors };
        }
        return { data: parsed, errors: [] };
    }
    catch (error) {
        errors.push({
            file: fileName,
            error: error instanceof Error ? error.message : String(error),
            fatal: true
        });
        return { data: [], errors };
    }
}
