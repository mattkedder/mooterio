// The ride location task must be defined before anything else loads, so
// Android can run it headless (screen off, UI closed) with only this entry.
import './src/recording/task';
import 'expo-router/entry';
