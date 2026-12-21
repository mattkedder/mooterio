// Signs release builds with Mooterio's permanent key, kept outside the project in
// ~/.mooterio/keystore.properties (storeFile, storePassword, keyAlias, keyPassword).
// Same key on every release = Android installs updates over the old app and keeps its data.
// Applied on `expo prebuild`, so a regenerated android/ folder keeps the right key.
const { withAppBuildGradle } = require('expo/config-plugins');

const BLOCK = `
        mooterioRelease {
            def props = new Properties()
            def propsFile = new File(System.getProperty('user.home'), '.mooterio/keystore.properties')
            if (propsFile.exists()) {
                propsFile.withInputStream { props.load(it) }
                storeFile file(props['storeFile'])
                storePassword props['storePassword']
                keyAlias props['keyAlias']
                keyPassword props['keyPassword']
            }
        }`;

function apply(gradle) {
  if (gradle.includes('mooterioRelease')) return gradle;
  gradle = gradle.replace(/signingConfigs \{/, `signingConfigs {${BLOCK}`);
  gradle = gradle.replace(
    /(release \{[\s\S]*?)signingConfig signingConfigs\.debug/,
    `$1// Permanent Mooterio key (see plugins/withReleaseSigning.js). Never the debug key:
            // a release signed with another key cannot update installed copies.
            if (!new File(System.getProperty('user.home'), '.mooterio/keystore.properties').exists()) {
                throw new GradleException('Missing ~/.mooterio/keystore.properties: restore the Mooterio signing key backup first.')
            }
            signingConfig signingConfigs.mooterioRelease`
  );
  return gradle;
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    c.modResults.contents = apply(c.modResults.contents);
    return c;
  });
};
module.exports.apply = apply;
