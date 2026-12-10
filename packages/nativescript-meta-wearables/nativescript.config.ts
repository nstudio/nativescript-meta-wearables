import { NativeScriptConfig } from '@nativescript/core';

export default {
  ios: {
    SPMPackages: [
      {
        name: 'MetaWearablesDAT',
        libs: [
          'MWDATCore',
          'MWDATCamera',
          'MWDATMotion',
          'MWDATInputs',
          'MWDATSpeech',
          'MWDATDisplay',
          'MWDATMockDevice',
        ],
        repositoryURL: 'https://github.com/meta/meta-wearables-dat-ios',
        version: '1.1.1',
      },
    ],
  },
} as NativeScriptConfig;
