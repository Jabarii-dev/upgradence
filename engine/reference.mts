// Hand-authored control. Never count as model output.
export const reference={
  async plan(_log:string){return {mode:'manual reference',changes:[]}},
  async patch(_plan:unknown,_feedback:string){return {file:'src/app.ts' as const,edits:[
    {line:19,replacement:'app.use(express.urlencoded({ extended: true }))'},
    {line:50,replacement:'const { item } = req.body ?? {}'},
    {line:56,replacement:''},
    {line:57,replacement:'return res.status(201).json(order)'},
    {line:73,replacement:''},
    {line:74,replacement:"app.delete('/orders/:id', (req: express.Request, res: express.Response) => {"}
  ]}}
}
