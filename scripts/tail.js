export default workflow('remote-job-tracker', 'Remote Job Tracker')
  .add(daily)
  .to(readSettings)
  .to(readProcessed)
  .to(readConfig)
  .to(discoveryLoop.onEachBatch(fetchListing.to(extractLinks.to(filterNew).to(fetchLoop.onEachBatch(fetchDetail.to(parsePositions).to(expandPositions.to(appendPositions)).to(appendProcessed.to(appendProcessedSheet))).onDone(aggregateStats).onEachBatch(nextBatch(fetchLoop))))).onDone(aggregateStats))
  .to(settingsRows)
  .to(updateSettings)
  .to(logComplete);
// analyze:
// .to( ->1
// discoveryLoop.onEachBatch( ->2
// fetchListing.to( ->3 extractLinks.to( ->4 filterNew.to( ->5 fetchLoop.onEachBatch( ->6 fetchDetail.to( ->7 parsePositions.to( ->8 expandPositions.to( ->9 appendPositions) ->8 .to( ->9 appendProcessed.to( ->10 appendProcessedSheet) ->9 ) ->8 ) ->7 .onDone() .onEachBatch( ->8 nextBatch( ->9 fetchLoop) ->8 ) ->7 (close fetchLoop.onEachBatch) ) ->6 (close fetchLoop branch .to( ) ->5? ) ->4 ) ->3 ) ->2 ??? Let's count char by char in tail.js analysis below
